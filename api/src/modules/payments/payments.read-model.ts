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
import { field, text, type Row } from '../../common/query/table-sorting.js';
import type { Actor } from '../auth/actor.js';
import { invoiceInclude } from '../invoices/invoices.includes.js';
import { PaymentStatus } from './payments.enums.js';

const config: ReadConfig = {
  search: ['referenceNumber'],
  fields: ['customerId'],
  deleted: true,
  date: 'paymentDate',
};
export const columns: Record<string, FilterKind> = {
  referenceNumber: { kind: 'string', path: ['referenceNumber'] },
  invoice: {
    kind: 'string',
    path: ['paymentAllocation_payment', 'some', 'invoice', 'invoiceNumber'],
  },
  customer: { kind: 'string', path: ['customer', 'name'] },
  paymentDate: { kind: 'date', path: ['paymentDate'] },
  date: { kind: 'date', path: ['paymentDate'] },
  amount: { kind: 'number', path: ['amount'] },
  paymentMethod: { kind: 'enum', path: ['method'] },
  method: { kind: 'enum', path: ['method'] },
  status: {
    kind: 'recordStatus',
    active: PaymentStatus.COMPLETED,
    removed: PaymentStatus.REVERSED,
  },
};
export const paymentReadOptions: ReadOptions = {
  include: {
    customer: true,
    paymentAllocation_payment: {
      include: { invoice: { include: invoiceInclude } },
    },
  },
  sorts: {
    customer: field('customer.name'),
    paymentDate: field('paymentDate'),
    date: field('paymentDate'),
    amount: field('amount'),
    method: field('method'),
    referenceNumber: field('referenceNumber'),
    deletedAt: field('deletedAt'),
    invoices: text((r) =>
      (r.paymentAllocation_payment ?? [])
        .map((a: Row) => a.invoice?.invoiceNumber ?? '')
        .join(', '),
    ),
    invoice: text((r) =>
      (r.paymentAllocation_payment ?? [])
        .map((a: Row) => a.invoice?.invoiceNumber ?? '')
        .join(', '),
    ),
    status: text((r) =>
      r.deletedAt ? PaymentStatus.REVERSED : PaymentStatus.COMPLETED,
    ),
  },
  reports: {},
};
export function paymentWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);
  if (q.invoiceId)
    where.paymentAllocation_payment = { some: { invoiceId: q.invoiceId } };
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
