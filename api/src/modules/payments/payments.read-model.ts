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

import { PaymentMethod as FilterPaymentMethod } from '../../generated/prisma/enums.js';
import type { Actor } from '../auth/actor.js';
import { invoiceInclude } from '../invoices/invoices.includes.js';

const config: ReadConfig = {
  search: ['referenceNumber'],
  fields: ['customerId', 'invoiceId'],
  date: 'paymentDate',
};
export const columns: Record<string, FilterKind> = {
  referenceNumber: { kind: 'string', path: ['referenceNumber'] },
  invoice: {
    kind: 'string',
    path: ['invoice', 'invoiceNumber'],
  },
  customer: { kind: 'string', path: ['customer', 'name'] },
  paymentDate: { kind: 'date', path: ['paymentDate'] },
  date: { kind: 'date', path: ['paymentDate'] },
  amount: { kind: 'number', path: ['amount'] },
  paymentMethod: {
    kind: 'enum',
    path: ['method'],
    values: Object.values(FilterPaymentMethod),
  },
  method: {
    kind: 'enum',
    path: ['method'],
    values: Object.values(FilterPaymentMethod),
  },
};
export const paymentReadOptions: ReadOptions = {
  include: {
    customer: true,
    invoice: { include: invoiceInclude },
  },
  sorts: {
    ...recordSorts,
    customer: field('customer.name'),
    paymentDate: field('paymentDate'),
    date: field('paymentDate'),
    amount: field('amount'),
    method: field('method'),
    referenceNumber: field('referenceNumber'),
    invoice: field('invoice.invoiceNumber'),
  },
};
export function paymentWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
