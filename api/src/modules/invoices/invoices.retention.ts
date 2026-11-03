import type { Prisma } from '../../generated/prisma/client.js';

// Every remaining invoice retains its related records until permanently deleted.
export const retainedInvoiceWhere: Prisma.InvoiceWhereInput = {};
