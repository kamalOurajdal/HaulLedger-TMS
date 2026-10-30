import {
  categoryLifecycle,
  categoryLifecycleInclude,
} from './expense-categories.lifecycle.js';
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

const config: ReadConfig = { search: ['name'], deleted: true };
export const columns: Record<string, FilterKind> = {};
export const expenseCategoryReadOptions: ReadOptions = {
  include: categoryLifecycleInclude,
  lifecycle: categoryLifecycle,
  sorts: {},
  reports: {},
};
export function expenseCategoryWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);
  if (q.purpose === 'available') where.active = true;

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
