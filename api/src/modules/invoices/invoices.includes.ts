import { Prisma } from '../../generated/prisma/client.js';
import { loadInclude } from '../loads/loads.includes.js';
export const invoiceInclude = {
  customer: true,
  invoiceLineItem_invoice: { include: { load: { include: loadInclude } } },
  paymentAllocation_invoice: {
    where: { payment: { deletedAt: null, reversedAt: null } },
    include: { payment: true },
  },
} satisfies Prisma.InvoiceInclude;
