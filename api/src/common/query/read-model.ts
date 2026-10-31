import { BadRequestException } from '@nestjs/common';
import type { Actor } from '../../modules/auth/actor.js';
import { found } from '../domain/domain-error.js';
import type { LifecycleActions } from '../domain/lifecycle.js';
import { dateRange, pageArgs, paged } from '../dto/query.dto.js';
import { ListQuery } from './list-query.dto.js';
import { tableSort, type SortDefinition } from './table-sorting.js';
export type RecordRow = Record<string, any>;
export type ReadDelegate = {
  findMany(args: any): Promise<RecordRow[]>;
  findFirst(args: any): Promise<RecordRow | null>;
  count(args: any): Promise<number>;
  aggregate(args: any): Promise<RecordRow>;
};
export interface ReadConfig {
  search: string[];
  fields?: string[];
  deleted?: boolean;
  date?: string;
  statuses?: readonly string[];
}
export function readWhere(
  a: Actor,
  q: ListQuery,
  config: ReadConfig,
): RecordRow {
  const where: RecordRow = {
    companyId: a.companyId,
    ...(config.deleted ? { deletedAt: null } : {}),
  };
  if (q.status) {
    if (!config.statuses?.includes(q.status))
      throw new BadRequestException('Unsupported status filter.');
    where.status = q.status;
  }
  if (q.search && config.search.length)
    where.OR = config.search.map((field) => ({
      [field]: { contains: q.search, mode: 'insensitive' },
    }));
  for (const field of config.fields ?? [])
    if ((q as RecordRow)[field]) where[field] = (q as RecordRow)[field];
  if (q.dateFrom || q.dateTo) where[config.date ?? 'createdAt'] = dateRange(q);
  return where;
}
export interface ReadOptions {
  lifecycle?: (row: any) => LifecycleActions;
  include?: RecordRow;
  sorts: Record<string, SortDefinition>;
  reports?: Record<string, SortDefinition>;
  map?: (row: RecordRow) => RecordRow;
  financialKey?: string;
  financials?: (rows: RecordRow[]) => Promise<Record<string, unknown>>;
  warningDays?: () => Promise<number>;
}
function rowFinancials(
  row: RecordRow,
  options: ReadOptions,
  summaries: RecordRow,
) {
  const key = options.financialKey;
  const financials = key
    ? {
        ...(summaries[key + ':' + row.id] ?? {}),
        ...(key === 'driver'
          ? {
              stats: summaries['driver-stats:' + row.id] ?? {},
              period: summaries['driver-period:' + row.id] ?? {},
            }
          : {}),
      }
    : undefined;
  return financials ? { financials } : {};
}
function readRow(
  row: RecordRow,
  options: ReadOptions,
  summaries: RecordRow = {},
) {
  return {
    ...(options.map ? options.map(row) : row),
    ...rowFinancials(row, options, summaries),
    ...(options.lifecycle ? { lifecycle: options.lifecycle(row) } : {}),
  };
}
export async function readPage(
  delegate: ReadDelegate,
  where: RecordRow,
  q: ListQuery,
  options: ReadOptions,
) {
  const sorting = tableSort(
    options.sorts,
    options.reports,
    q.sortBy,
    q.sortOrder,
  );
  const financials = options.financials ?? (async () => ({}));
  if (sorting.sort) {
    const rows = await delegate.findMany({
      where,
      ...(options.include ? { include: options.include } : {}),
    });
    const records = rows.map((row) => readRow(row, options));
    const summaries = sorting.financials ? await financials(rows) : {};
    const warningDays = sorting.compliance
      ? ((await options.warningDays?.()) ?? 60)
      : 60;
    const data = sorting
      .sort(records, summaries, warningDays)
      .slice((q.page - 1) * q.pageSize, q.page * q.pageSize);
    const pageSummaries = sorting.financials
      ? summaries
      : await financials(data);
    return paged(
      data.map((row) => ({
        ...row,
        ...rowFinancials(row, options, pageSummaries),
      })),
      rows.length,
      q,
    );
  }
  const [rows, total] = await Promise.all([
    delegate.findMany({
      where,
      ...pageArgs(q),
      orderBy: sorting.orderBy,
      ...(options.include ? { include: options.include } : {}),
    }),
    delegate.count({ where }),
  ]);
  const summaries = await financials(rows);
  return paged(
    rows.map((row) => readRow(row, options, summaries)),
    total,
    q,
  );
}
export async function readDetail(
  delegate: ReadDelegate,
  where: RecordRow,
  options: ReadOptions,
) {
  const row = found(
    await delegate.findFirst({ where, include: options.include }),
    'Record',
  );
  return {
    data: readRow(row, options, (await options.financials?.([row])) ?? {}),
  };
}
export function aggregateMetrics(delegate: ReadDelegate, where: RecordRow) {
  const count = (extra: RecordRow = {}) =>
    delegate.count({ where: { AND: [where, extra] } });
  const totals = async (fields: string[], extra: RecordRow = {}) => {
    const result = await delegate.aggregate({
      where: { AND: [where, extra] },
      _sum: Object.fromEntries(fields.map((field) => [field, true])),
    });
    return Object.fromEntries(
      fields.map((field) => [field, Number(result._sum[field] ?? 0)]),
    );
  };
  return { count, totals };
}
