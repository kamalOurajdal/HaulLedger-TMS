import { isOneOf } from '../../common/domain/enum-values.js';
import { decimal, sum } from '../../common/domain/money.js';
import type { RecordRow } from '../../common/query/read-model.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { InvoiceStatus } from './invoices.enums.js';

export function agingDates(now = new Date()) {
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  return { today, soon: new Date(today.getTime() + 7 * 86400000) };
}
export function effectiveInvoiceStatus(
  status: InvoiceStatus,
  dueDate: Date,
  now = new Date(),
) {
  if (
    isOneOf(status, [
      InvoiceStatus.DRAFT,
      InvoiceStatus.VOID,
      InvoiceStatus.PAID,
      InvoiceStatus.PARTIALLY_PAID,
    ])
  )
    return status;
  const { today, soon } = agingDates(now);
  return dueDate < today
    ? InvoiceStatus.OVERDUE
    : dueDate <= soon
      ? InvoiceStatus.DUE_SOON
      : InvoiceStatus.SENT;
}
export function invoiceStatusFilter(
  status?: InvoiceStatus,
): Prisma.InvoiceWhereInput {
  const open: InvoiceStatus[] = [
    InvoiceStatus.SENT,
    InvoiceStatus.DUE_SOON,
    InvoiceStatus.OVERDUE,
  ];
  const { today, soon } = agingDates();
  if (status === InvoiceStatus.OVERDUE)
    return { status: { in: open }, dueDate: { lt: today } };
  if (status === InvoiceStatus.DUE_SOON)
    return { status: { in: open }, dueDate: { gte: today, lte: soon } };
  if (status === InvoiceStatus.SENT)
    return { status: { in: open }, dueDate: { gt: soon } };
  return { status };
}

export function invoiceReadRow(row: RecordRow) {
  const paid = sum(
    (row.paymentAllocation_invoice ?? []).map((v: RecordRow) => v.amount),
  );
  return {
    ...row,
    status: effectiveInvoiceStatus(row.status, row.dueDate),
    paidAmount: paid,
    balance:
      row.status === InvoiceStatus.VOID
        ? decimal(0)
        : decimal(row.total).minus(paid),
  };
}
