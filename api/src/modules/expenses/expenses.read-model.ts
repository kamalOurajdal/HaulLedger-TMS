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
  type Row,
} from '../../common/query/table-sorting.js';
import { PaidBy as FilterPaidBy } from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { expenseInclude } from '../expenses/expenses.includes.js';
import { AdjustmentType, ExpenseStatus } from './expenses.enums.js';
import { expenseLifecycle } from './expenses.lifecycle.js';

const config: ReadConfig = {
  statuses: Object.values(ExpenseStatus),
  search: ['description'],
  fields: [
    'tripId',
    'truckId',
    'trailerId',
    'driverId',
    'categoryId',
    'vendorId',
  ],
  deleted: true,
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
  status: {
    kind: 'recordStatus',
    field: 'voidedAt',
    active: ExpenseStatus.RECORDED,
    removed: ExpenseStatus.VOID,
  },
};
export const expenseReadOptions: ReadOptions = {
  lifecycle: expenseLifecycle,
  map: (row) => ({
    ...row,
    status: row.voidedAt ? ExpenseStatus.VOID : ExpenseStatus.RECORDED,
  }),
  include: expenseInclude,
  sorts: {
    description: text(
      (r) => r.description?.trim() || r.category?.name || 'Expense',
    ),
    date: field('date'),
    category: field('category.name'),
    vendor: field('vendor.name'),
    trip: field('trip.tripNumber'),
    truck: text(equipment),
    amount: field('amount'),
    paidBy: field('paidBy'),
    status: text((r) =>
      r.voidedAt ? ExpenseStatus.VOID : ExpenseStatus.RECORDED,
    ),
    adjustment: text((r) => {
      const adjustment = r.driverExpenseAdjustment_expense?.find(
        (a: Row) => a.type !== AdjustmentType.NONE,
      );
      return adjustment?.type === AdjustmentType.REIMBURSE
        ? `Reimburse ${adjustment.percentage}%`
        : adjustment?.type === AdjustmentType.DEDUCT
          ? `Deduct ${adjustment.percentage}%`
          : 'No adjustment';
    }),
  },
  reports: {
    date: field('date'),
    amount: field('amount'),
    description: text(
      (r) =>
        r.description ??
        r.serviceType ??
        [r.city, r.state].filter(Boolean).join(', '),
    ),
    vendor: field('vendor.name'),
  },
};
export function expenseWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);
  if (q.status) {
    delete where.status;
    where.voidedAt = q.status === ExpenseStatus.VOID ? { not: null } : null;
  }

  if ('paidBy' in q && q.paidBy) where.paidBy = q.paidBy;
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
