import { InvoiceStatus } from './invoices.enums.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
export const invoiceLifecycleInclude = {
  _count: { select: { paymentAllocation_invoice: true } },
  paymentAllocation_invoice: {
    where: { payment: { deletedAt: null, reversedAt: null } },
    include: { payment: true },
  },
} satisfies Prisma.InvoiceInclude;
type Record = Prisma.InvoiceGetPayload<{
  include: typeof invoiceLifecycleInclude;
}>;
export function invoiceLifecycle(row: Record) {
  if (row.voidedAt) return {};
  return row.status === InvoiceStatus.DRAFT
    ? {
        delete: eligibility(
          dependency(
            row._count.paymentAllocation_invoice,
            ErrorCode.PAYMENT_HISTORY,
            'payment allocation(s) exist. Draft deletion requires no payment history.',
          ),
        ),
      }
    : row.status === InvoiceStatus.VOID
      ? {}
      : {
          void: eligibility(
            dependency(
              row.paymentAllocation_invoice.length,
              ErrorCode.PAYMENT_REVERSAL_REQUIRED,
              'effective payment(s) must be reversed before voiding this invoice.',
            ),
          ),
        };
}
