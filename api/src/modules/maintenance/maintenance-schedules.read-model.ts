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
import { equipment, field, text } from '../../common/query/table-sorting.js';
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
    equipment: text(equipment),
    serviceType: field('serviceType'),
    due: text((r) =>
      r.nextDueDate
        ? new Date(r.nextDueDate).toISOString()
        : `${Number(r.nextDueMileage ?? 0).toLocaleString('en-US')} mi`,
    ),
    status: field('status'),
  },
  reports: {},
};
export function maintenanceScheduleWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
