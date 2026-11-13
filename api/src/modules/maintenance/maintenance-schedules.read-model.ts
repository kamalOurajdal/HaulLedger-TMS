import { field, recordSorts } from '../../common/query/table-sorting.js';
import { MaintenanceScheduleStatus } from './maintenance.enums.js';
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

const config: ReadConfig = {
  deleted: true,
  search: ['serviceType'],
  fields: ['truckId', 'trailerId'],
  statuses: Object.values(MaintenanceScheduleStatus),
};
export const columns: Record<string, FilterKind> = {};
export const maintenanceScheduleReadOptions: ReadOptions = {
  include: { truck: true, trailer: true },
  sorts: {
    ...recordSorts,
    serviceType: field('serviceType'),
    status: field('status'),
  },
};
export function maintenanceScheduleWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
