import { MaintenanceStatus } from './maintenance.enums.js';
import { maintenanceLifecycle } from './maintenance.lifecycle.js';
import { sum } from '../../common/domain/money.js';
import { expenseLifecycle } from '../expenses/expenses.lifecycle.js';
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
import {
  equipment,
  field,
  text,
  number,
} from '../../common/query/table-sorting.js';
import type { Actor } from '../auth/actor.js';
import { expenseInclude } from '../expenses/expenses.includes.js';

const config: ReadConfig = {
  statuses: Object.values(MaintenanceStatus),
  search: ['serviceType', 'description'],
  fields: ['truckId', 'trailerId', 'vendorId'],
  deleted: true,
  date: 'serviceDate',
};
export const columns: Record<string, FilterKind> = {
  truck: { kind: 'string', path: ['truck', 'unitNumber'] },
  trailer: { kind: 'string', path: ['trailer', 'unitNumber'] },
  status: {
    kind: 'constant',
    value: MaintenanceStatus.RECORDED,
  },
  serviceDate: { kind: 'date', path: ['serviceDate'] },
  lastServiceDate: { kind: 'date', path: ['serviceDate'] },
  serviceType: { kind: 'string', path: ['serviceType'] },
  equipment: { kind: 'equipment' },
  vendor: { kind: 'string', path: ['vendor', 'name'] },
  odometer: { kind: 'number', path: ['odometer'] },
  cost: { kind: 'number', path: ['cost'] },
};
export const maintenanceReadOptions: ReadOptions = {
  lifecycle: maintenanceLifecycle,
  include: {
    schedule: { select: { id: true, deletedAt: true, status: true } },
    truck: true,
    trailer: true,
    vendor: true,
    expenses: {
      where: { deletedAt: null },
      include: expenseInclude,
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    },
  },
  map: (row) => ({
    ...row,
    cost: sum(row.expenses.map((expense: RecordRow) => expense.amount)).toFixed(
      2,
    ),
    expenses: row.expenses.map((expense: RecordRow) => ({
      ...expense,
      lifecycle: expenseLifecycle(
        expense as Parameters<typeof expenseLifecycle>[0],
      ),
    })),
  }),
  sorts: {
    serviceDate: field('serviceDate'),
    serviceType: field('serviceType'),
    equipment: text(equipment),
    vendor: field('vendor.name'),
    odometer: field('odometer'),
    cost: number((row) => row.cost),
    expenses: number((r) => r.expenses.length),
  },
  reports: {
    date: field('serviceDate'),
    amount: number((row) => row.cost),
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
  delete where.status;

  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
