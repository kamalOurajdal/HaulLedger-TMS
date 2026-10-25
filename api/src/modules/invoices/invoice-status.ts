import type { InvoiceStatus } from '../../generated/prisma/enums.js';
import type { Prisma } from '../../generated/prisma/client.js';
export function agingDates(now = new Date()) {
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  return { today, soon: new Date(today.getTime() + 7 * 86400000) };
}
export function effectiveInvoiceStatus(
  status: string,
  dueDate: Date,
  now = new Date(),
) {
  if (['DRAFT', 'VOID', 'PAID', 'PARTIALLY_PAID'].includes(status))
    return status;
  const { today, soon } = agingDates(now);
  return dueDate < today ? 'OVERDUE' : dueDate <= soon ? 'DUE_SOON' : 'SENT';
}
export function invoiceStatusFilter(
  status?: InvoiceStatus,
): Prisma.InvoiceWhereInput {
  const open: InvoiceStatus[] = ['SENT', 'DUE_SOON', 'OVERDUE'];
  const { today, soon } = agingDates();
  if (status === 'OVERDUE')
    return { status: { in: open }, dueDate: { lt: today } };
  if (status === 'DUE_SOON')
    return { status: { in: open }, dueDate: { gte: today, lte: soon } };
  if (status === 'SENT') return { status: { in: open }, dueDate: { gt: soon } };
  return { status };
}
