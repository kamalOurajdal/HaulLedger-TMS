import { LoadStatus } from './loads.enums.js';
import { TripLoadStatus } from '../trips/trips.enums.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { retainedDocumentWhere } from '../documents/documents.retention.js';
import { retainedInvoiceWhere } from '../invoices/invoices.retention.js';
import { retainedSettlementWhere } from '../settlements/settlements.retention.js';
import { executedTripLoadWhere } from '../trips/trips.execution.js';

export const executedLoadWhere: Prisma.LoadWhereInput = {
  OR: [
    {
      status: {
        in: [
          LoadStatus.PICKED_UP,
          LoadStatus.IN_TRANSIT,
          LoadStatus.DELIVERED,
          LoadStatus.INVOICED,
          LoadStatus.PAID,
        ],
      },
    },
    { tripLoad_load: { some: executedTripLoadWhere } },
  ],
};
export const retainedLoadWhere: Prisma.LoadWhereInput = {
  OR: [
    { deletedAt: null },
    executedLoadWhere,
    { tripLoad_load: { some: { status: { not: TripLoadStatus.REMOVED } } } },
    { invoiceLineItem_load: { some: { invoice: retainedInvoiceWhere } } },
    {
      settlementLineItem_load: {
        some: { settlement: retainedSettlementWhere },
      },
    },
    { document_load: { some: retainedDocumentWhere } },
  ],
};
