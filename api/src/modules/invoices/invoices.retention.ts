import { InvoiceStatus } from './invoices.enums.js';
import type { Prisma } from '../../generated/prisma/client.js';

// Payment allocations are posted history, including reversed payments.
export const retainedInvoiceWhere: Prisma.InvoiceWhereInput = {
  OR: [
    { deletedAt: null },
    { status: { not: InvoiceStatus.DRAFT } },
    { voidedAt: { not: null } },
    { paymentAllocation_invoice: { some: {} } },
  ],
};
