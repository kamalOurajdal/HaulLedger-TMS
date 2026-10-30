import { InboxStatus } from '../inbox/inbox.enums.js';
import { DocumentStatus } from './documents.enums.js';
import { LoadStatus } from '../loads/loads.enums.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  protectedAdjustmentWhere,
  retainedSettlementWhere,
} from '../settlements/settlements.retention.js';
import { retainedInvoiceWhere } from '../invoices/invoices.retention.js';
import {
  executedTripWhere,
  executedTripLoadWhere,
} from '../trips/trips.execution.js';

export const protectedInboxWhere: Prisma.InboxItemWhereInput = {
  OR: [
    { status: { in: [InboxStatus.PROCESSING, InboxStatus.PROCESSED] } },
    { processedEntityId: { not: null } },
    { extractionResult_inboxItem: { some: { confirmed: true } } },
  ],
};
export const retainedInboxWhere: Prisma.InboxItemWhereInput = {
  OR: [{ deletedAt: null }, protectedInboxWhere],
};

// Storage and foreign keys are retained on deletion; they alone are not evidence.
export const protectedDocumentWhere: Prisma.DocumentWhereInput = {
  OR: [
    { status: { in: [DocumentStatus.VERIFIED, DocumentStatus.ARCHIVED] } },
    { inboxItem_document: { some: protectedInboxWhere } },
    { trip: executedTripWhere },
    {
      load: {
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
          { invoiceLineItem_load: { some: { invoice: retainedInvoiceWhere } } },
          {
            settlementLineItem_load: {
              some: { settlement: retainedSettlementWhere },
            },
          },
        ],
      },
    },
    {
      expense: {
        OR: [
          { voidedAt: { not: null } },
          {
            driverExpenseAdjustment_expense: { some: protectedAdjustmentWhere },
          },
          {
            fuelTransaction_expense: {
              some: {
                OR: [{ voidedAt: { not: null } }, { odometer: { not: null } }],
              },
            },
          },
          {
            maintenanceRecord_expense: {
              some: {
                OR: [{ voidedAt: { not: null } }, { odometer: { not: null } }],
              },
            },
          },
        ],
      },
    },
  ],
};
export const retainedDocumentWhere: Prisma.DocumentWhereInput = {
  OR: [{ deletedAt: null }, protectedDocumentWhere],
};
