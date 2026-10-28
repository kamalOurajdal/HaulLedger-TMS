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
import type { Actor } from '../auth/actor.js';
import { expenseInclude } from '../expenses/expenses.includes.js';
import { AdjustmentType, ExpenseStatus } from './expenses.enums.js';

const config: ReadConfig = {
  search: ['description'],
  fields: [
    'tripId',
    'truckId',
    'trailerId',
    'driverId',
    'loadId',
    'categoryId',
    'vendorId',
  ],
  deleted: true,
  date: 'date',
};
export const columns: Record<string, FilterKind> = {
  description: { kind: 'string', path: ['description'] },
  date: { kind: 'date', path: ['date'] },
  category: { kind: 'string', path: ['category', 'name'] },
  vendor: { kind: 'string', path: ['vendor', 'name'] },
  trip: { kind: 'string', path: ['trip', 'tripNumber'] },
  load: { kind: 'string', path: ['load', 'loadNumber'] },
  truck: { kind: 'string', path: ['truck', 'unitNumber'] },
  amount: { kind: 'number', path: ['amount'] },
  paidByType: { kind: 'enum', path: ['paidBy'] },
  paidBy: { kind: 'enum', path: ['paidBy'] },
  status: {
    kind: 'recordStatus',
    active: ExpenseStatus.RECORDED,
    removed: ExpenseStatus.ARCHIVED,
  },
};
export const expenseReadOptions: ReadOptions = {
  include: expenseInclude,
  sorts: {
    description: text(
      (r) => r.description?.trim() || r.category?.name || 'Expense',
    ),
    date: field('date'),
    category: field('category.name'),
    vendor: field('vendor.name'),
    trip: field('trip.tripNumber'),
    load: field('load.loadNumber'),
    truck: text(equipment),
    amount: field('amount'),
    paidBy: field('paidBy'),
    status: text((r) =>
      r.deletedAt ? ExpenseStatus.ARCHIVED : ExpenseStatus.RECORDED,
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

  if ('paidBy' in q && q.paidBy) where.paidBy = q.paidBy;
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
