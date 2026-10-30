import {
  columnFilterWhere,
  type FilterKind,
} from '../../common/query/column-filters.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  readWhere,
  type ReadConfig,
  type ReadOptions,
  type RecordRow,
} from '../../common/query/read-model.js';
import { field } from '../../common/query/table-sorting.js';
import { PerDiemStatus as FilterPerDiemStatus } from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { tripAssets } from '../trips/trips.includes.js';
import { PerDiemStatus } from './per-diems.enums.js';
import {
  perDiemLifecycle,
  perDiemLifecycleInclude,
} from './per-diems.lifecycle.js';

const config: ReadConfig = {
  deleted: true,
  search: [],
  fields: ['driverId', 'tripId'],
  statuses: Object.values(PerDiemStatus),
  date: 'date',
};
export const columns: Record<string, FilterKind> = {
  driver: { kind: 'driverName', nested: true },
  date: { kind: 'date', path: ['date'] },
  trip: { kind: 'string', path: ['trip', 'tripNumber'] },
  amount: { kind: 'number', path: ['amount'] },
  rate: { kind: 'number', path: ['baseRate'] },
  dailyRate: { kind: 'number', path: ['baseRate'] },
  settlement: { kind: 'string', path: ['settlement', 'settlementNumber'] },
  status: {
    kind: 'enum',
    path: ['status'],
    values: Object.values(FilterPerDiemStatus),
  },
};
export const perDiemReadOptions: ReadOptions = {
  lifecycle: perDiemLifecycle,
  include: {
    driver: true,
    trip: { include: tripAssets },
    ...perDiemLifecycleInclude,
  },
  sorts: {
    date: field('date'),
    amount: field('amount'),
    status: field('status'),
  },
  reports: {},
};
export function perDiemWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
