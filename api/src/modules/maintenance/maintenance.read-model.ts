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
import { expenseInclude } from '../expenses/expenses.includes.js';

const config: ReadConfig = {
  search: ['serviceType', 'description'],
  fields: ['truckId', 'trailerId', 'vendorId'],
  deleted: true,
  date: 'serviceDate',
};
export const columns: Record<string, FilterKind> = {
  serviceDate: { kind: 'date', path: ['serviceDate'] },
  lastServiceDate: { kind: 'date', path: ['serviceDate'] },
  serviceType: { kind: 'string', path: ['serviceType'] },
  equipment: { kind: 'equipment' },
  vendor: { kind: 'string', path: ['vendor', 'name'] },
  odometer: { kind: 'number', path: ['odometer'] },
  cost: { kind: 'number', path: ['cost'] },
};
export const maintenanceReadOptions: ReadOptions = {
  include: {
    truck: true,
    trailer: true,
    vendor: true,
    expense: { include: expenseInclude },
  },
  sorts: {
    serviceDate: field('serviceDate'),
    serviceType: field('serviceType'),
    equipment: text(equipment),
    vendor: field('vendor.name'),
    odometer: field('odometer'),
    cost: field('cost'),
    expense: text((r) => (r.expenseId ? 'View expense' : '')),
  },
  reports: {
    date: field('serviceDate'),
    amount: field('cost'),
    description: text(
      (r) =>
        r.description ??
        r.serviceType ??
        [r.city, r.state].filter(Boolean).join(', '),
    ),
    vendor: field('vendor.name'),
  },
};
export function maintenanceWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
