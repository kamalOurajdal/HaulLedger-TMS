import { Prisma } from '../../generated/prisma/client.js';
import { loadInclude } from '../loads/loads.includes.js';
export const invoiceInclude = {
  customer: true,
  invoiceLineItem_invoice: { include: { load: { include: loadInclude } } },
  payments: true,
} satisfies Prisma.InvoiceInclude;
