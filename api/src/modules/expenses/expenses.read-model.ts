import { field, recordSorts } from '../../common/query/table-sorting.js';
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

import { PaidBy as FilterPaidBy } from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { expenseInclude } from '../expenses/expenses.includes.js';

const config: ReadConfig = {
  search: ['description'],
  fields: [
    'tripId',
    'truckId',
    'trailerId',
    'driverId',
    'categoryId',
    'maintenanceRecordId',
    'vendorId',
  ],
  date: 'date',
};
export const columns: Record<string, FilterKind> = {
  trailer: { kind: 'string', path: ['trailer', 'unitNumber'] },
  driver: { kind: 'driverName', nested: true },
  description: { kind: 'string', path: ['description'] },
  date: { kind: 'date', path: ['date'] },
  category: { kind: 'string', path: ['category', 'name'] },
  vendor: { kind: 'string', path: ['vendor', 'name'] },
  trip: { kind: 'string', path: ['trip', 'tripNumber'] },
  truck: { kind: 'string', path: ['truck', 'unitNumber'] },
  amount: { kind: 'number', path: ['amount'] },
  paidByType: {
    kind: 'enum',
    path: ['paidBy'],
    values: Object.values(FilterPaidBy),
  },
  paidBy: {
    kind: 'enum',
    path: ['paidBy'],
    values: Object.values(FilterPaidBy),
  },
};
export const expenseReadOptions: ReadOptions = {
  include: expenseInclude,
  sorts: {
    ...recordSorts,
    description: field('description'),
    date: field('date'),
    category: field('category.name'),
    vendor: field('vendor.name'),
    trip: field('trip.tripNumber'),
    truck: field('truck.unitNumber'),
    amount: field('amount'),
    paidBy: field('paidBy'),
  },
};
export function expenseWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  if ('paidBy' in q && q.paidBy) where.paidBy = q.paidBy;
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
