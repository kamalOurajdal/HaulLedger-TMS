import { field, recordSorts } from '../../common/query/table-sorting.js';
import { sum } from '../../common/domain/money.js';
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
import { expenseInclude } from '../expenses/expenses.includes.js';

const config: ReadConfig = {
  search: ['serviceType', 'description'],
  fields: ['truckId', 'trailerId', 'vendorId'],
  deleted: true,
  date: 'serviceDate',
};
export const columns: Record<string, FilterKind> = {
  truck: { kind: 'string', path: ['truck', 'unitNumber'] },
  trailer: { kind: 'string', path: ['trailer', 'unitNumber'] },
  serviceDate: { kind: 'date', path: ['serviceDate'] },
  lastServiceDate: { kind: 'date', path: ['serviceDate'] },
  serviceType: { kind: 'string', path: ['serviceType'] },
  equipment: { kind: 'equipment' },
  vendor: { kind: 'string', path: ['vendor', 'name'] },
  odometer: { kind: 'number', path: ['odometer'] },
};
export const maintenanceReadOptions: ReadOptions = {
  include: {
    schedule: { select: { id: true, deletedAt: true, status: true } },
    truck: true,
    trailer: true,
    vendor: true,
    expenses: {
      include: expenseInclude,
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    },
  },
  map: (row) => ({
    ...row,
    cost: sum(row.expenses.map((expense: RecordRow) => expense.amount)).toFixed(
      2,
    ),
    expenses: row.expenses,
  }),
  sorts: {
    ...recordSorts,
    serviceDate: field('serviceDate'),
    serviceType: field('serviceType'),
    vendor: field('vendor.name'),
    odometer: field('odometer'),
    date: field('serviceDate'),
    description: field('description'),
  },
};
export function maintenanceWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
