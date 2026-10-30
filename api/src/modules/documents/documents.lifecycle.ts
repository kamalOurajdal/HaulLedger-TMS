import { DocumentStatus } from './documents.enums.js';
import { TripStatus } from '../trips/trips.enums.js';
import { LoadStatus } from '../loads/loads.enums.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { retainedInboxWhere } from './documents.retention.js';
import {
  protectedAdjustmentWhere,
  retainedSettlementWhere,
} from '../settlements/settlements.retention.js';
import { retainedInvoiceWhere } from '../invoices/invoices.retention.js';
import {
  retainedFuelOperationWhere,
  retainedMaintenanceOperationWhere,
} from '../expenses/expenses.retention.js';
import { executedTripLoadWhere } from '../trips/trips.execution.js';
export const documentLifecycleInclude = {
  inboxItem_document: {
    where: retainedInboxWhere,
    select: { id: true, status: true },
  },
  load: {
    select: {
      deletedAt: true,
      status: true,
      _count: {
        select: {
          tripLoad_load: { where: executedTripLoadWhere },
          invoiceLineItem_load: { where: { invoice: retainedInvoiceWhere } },
          settlementLineItem_load: {
            where: { settlement: retainedSettlementWhere },
          },
        },
      },
    },
  },
  trip: {
    select: {
      deletedAt: true,
      startedAt: true,
      endDate: true,
      status: true,
      startOdometer: true,
      endOdometer: true,
      _count: { select: { tripLoad_trip: { where: executedTripLoadWhere } } },
    },
  },
  expense: {
    select: {
      deletedAt: true,
      voidedAt: true,
      _count: {
        select: {
          driverExpenseAdjustment_expense: { where: protectedAdjustmentWhere },
          fuelTransaction_expense: { where: retainedFuelOperationWhere },
          maintenanceRecord_expense: {
            where: retainedMaintenanceOperationWhere,
          },
        },
      },
    },
  },
} satisfies Prisma.DocumentInclude;
type Document = Prisma.DocumentGetPayload<{
  include: typeof documentLifecycleInclude;
}>;
export function documentHasBusinessHistory(row: Document) {
  return !!(
    isOneOf(row.status, [DocumentStatus.VERIFIED, DocumentStatus.ARCHIVED]) ||
    (row.expense &&
      (!row.expense.deletedAt ||
        row.expense.voidedAt ||
        Object.values(row.expense._count).some(Boolean))) ||
    (row.trip &&
      (row.trip.startedAt ||
        row.trip.endDate ||
        row.trip.startOdometer != null ||
        row.trip.endOdometer != null ||
        isOneOf(row.trip.status, [
          TripStatus.IN_PROGRESS,
          TripStatus.COMPLETED,
        ]) ||
        row.trip._count.tripLoad_trip)) ||
    (!!row.load &&
      (!isOneOf(row.load.status, [
        LoadStatus.DRAFT,
        LoadStatus.AVAILABLE,
        LoadStatus.CANCELLED,
      ]) ||
        Object.values(row.load._count).some(Boolean)))
  );
}
export function documentLifecycle(row: Document) {
  const protectedRecord = documentHasBusinessHistory(row);
  return {
    delete: eligibility(
      protectedRecord && {
        code: ErrorCode.DOCUMENT_RETENTION,
        message:
          'This document supports verified, executed, or financial history. Archive it to retain the file and its relationships.',
      },
      dependency(
        row.inboxItem_document.length,
        ErrorCode.EXTRACTION_HISTORY,
        'inbox item(s) reference this source document. Archive it to retain extraction history.',
      ),
    ),
    ...(row.status !== DocumentStatus.ARCHIVED
      ? { archive: eligibility() }
      : {}),
  };
}
