import { loadReadRow } from '../loads/loads.response.js';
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
import { field, number, text } from '../../common/query/table-sorting.js';
import { InvoiceStatus as FilterInvoiceStatus } from '../../generated/prisma/enums.js';
import { InvoiceStatus } from './invoices.enums.js';
import {
  invoiceLifecycle,
  invoiceLifecycleInclude,
} from './invoices.lifecycle.js';

import type { Actor } from '../auth/actor.js';
import { invoiceInclude } from '../invoices/invoices.includes.js';
import { invoiceReadRow, invoiceStatusFilter } from './invoice-status.js';

const config: ReadConfig = {
  search: ['invoiceNumber'],
  fields: ['customerId', 'loadId'],
  deleted: true,
  date: 'invoiceDate',
  statuses: Object.values(InvoiceStatus),
};
export const columns: Record<string, FilterKind> = {
  invoiceNumber: { kind: 'string', path: ['invoiceNumber'] },
  customer: { kind: 'string', path: ['customer', 'name'] },
  invoiceDate: { kind: 'date', path: ['invoiceDate'] },
  dueDate: { kind: 'date', path: ['dueDate'] },
  total: { kind: 'number', path: ['total'] },
  status: {
    kind: 'enum',
    path: ['status'],
    values: Object.values(FilterInvoiceStatus),
  },
};
export const invoiceReadOptions: ReadOptions = {
  include: { ...invoiceInclude, ...invoiceLifecycleInclude },
  lifecycle: invoiceLifecycle,
  sorts: {
    invoiceNumber: field('invoiceNumber'),
    customer: field('customer.name'),
    invoiceDate: field('invoiceDate'),
    dueDate: field('dueDate'),
    total: field('total'),
    paid: number((r) => r.paidAmount),
    balance: number((r) => r.balance),
    status: text((r) => r.status),
  },
  reports: {},
  map: (row) => ({
    ...invoiceReadRow(row),
    ...(row.invoiceLineItem_invoice
      ? {
          invoiceLineItem_invoice: row.invoiceLineItem_invoice.map(
            (line: RecordRow) => ({
              ...line,
              ...(line.load ? { load: loadReadRow(line.load) } : {}),
            }),
          ),
        }
      : {}),
  }),
};
export function invoiceWhere(a: Actor, q: ListQuery): RecordRow {
  const where = readWhere(a, q, config);
  if (q.status)
    Object.assign(where, invoiceStatusFilter(q.status as InvoiceStatus));
  if (q.loadId) {
    delete where.loadId;
    where.invoiceLineItem_invoice = { some: { loadId: q.loadId } };
  }
  const filters = columnFilterWhere(columns, q.filters ?? q.columnFilters);
  if (filters.length)
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...filters];
  return where;
}
