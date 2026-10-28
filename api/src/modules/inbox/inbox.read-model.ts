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
import type { Actor } from '../auth/actor.js';
import { InboxStatus } from './inbox.enums.js';

const config: ReadConfig = {
  search: ['rawText'],
  statuses: Object.values(InboxStatus),
  date: 'receivedAt',
};
export const columns: Record<string, FilterKind> = {
  title: { kind: 'string', path: ['rawText'] },
  status: { kind: 'enum', path: ['status'] },
  source: { kind: 'enum', path: ['source'] },
};
export const inboxReadOptions: ReadOptions = {
  include: { document: true, extractionResult_inboxItem: true },
  sorts: {},
  reports: {},
};
export function inboxWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
