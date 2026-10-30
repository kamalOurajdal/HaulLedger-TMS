import { TripLoadStatus } from '../trips/trips.enums.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { LoadStatus } from './loads.enums.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { retainedInvoiceWhere } from '../invoices/invoices.retention.js';
import { retainedSettlementWhere } from '../settlements/settlements.retention.js';
import { retainedDocumentWhere } from '../documents/documents.retention.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';

export const loadLifecycleInclude = {
  tripLoad_load: {
    include: {
      trip: { include: { truck: true, driver: true, trailer: true } },
    },
  },
  _count: {
    select: {
      invoiceLineItem_load: { where: { invoice: retainedInvoiceWhere } },
      settlementLineItem_load: {
        where: { settlement: retainedSettlementWhere },
      },
      document_load: {
        where: retainedDocumentWhere,
      },
    },
  },
} satisfies Prisma.LoadInclude;
type LifecycleLoad = Prisma.LoadGetPayload<{
  include: typeof loadLifecycleInclude;
}>;
export function loadLifecycle(load: LifecycleLoad) {
  const active = load.tripLoad_load.find((link) =>
    isOneOf(link.status, [
      TripLoadStatus.ASSIGNED,
      TripLoadStatus.DISPATCHED,
      TripLoadStatus.IN_PROGRESS,
    ]),
  );
  const assignment = active && {
    code: ErrorCode.ACTIVE_TRIP_ASSIGNMENT,
    message: `This load is currently assigned to Trip ${active.trip.tripNumber}. Remove it from the trip before deleting or cancelling.`,
    href: `/trips/${active.tripId}`,
  };
  const executed =
    load.tripLoad_load.some(
      (link) =>
        link.executionStartedAt ||
        isOneOf(link.status, [
          TripLoadStatus.IN_PROGRESS,
          TripLoadStatus.COMPLETED,
        ]),
    ) ||
    isOneOf(load.status, [
      LoadStatus.PICKED_UP,
      LoadStatus.IN_TRANSIT,
      LoadStatus.DELIVERED,
      LoadStatus.INVOICED,
      LoadStatus.PAID,
    ]);
  return {
    delete: eligibility(
      assignment,
      executed && {
        code: ErrorCode.EXECUTION_HISTORY,
        message: 'This load has execution history and must be retained.',
      },
      dependency(
        load._count.invoiceLineItem_load,
        ErrorCode.INVOICE_HISTORY,
        'active or protected invoice line(s) reference this load. Resolve draft invoices or retain issued billing history.',
        "http://localhost:4200/loads"
      ),
      dependency(
        load._count.settlementLineItem_load,
        ErrorCode.SETTLEMENT_HISTORY,
        'active or protected settlement line(s) reference this load. Retain its pay history.',
        "http://localhost:4200/loads"
      ),
      dependency(
        load._count.document_load,
        ErrorCode.DOCUMENT_RETENTION,
        'active or protected document(s) reference this load. Remove disposable documents first; retain required evidence.',
        "http://localhost:4200/loads"
      ),
    ),
    cancel: eligibility(
      assignment,
      load.status === LoadStatus.CANCELLED && {
        code: ErrorCode.INVALID_STATE,
        message: 'Loads that have already been cancelled cannot be cancelled again.',
      },
      load.status === LoadStatus.DELIVERED && {
        code: ErrorCode.INVALID_STATE,
        message: 'Delivered loads cannot be cancelled.',
      },
      load.status === LoadStatus.INVOICED && {
        code: ErrorCode.INVALID_STATE,
        message: 'Billed loads cannot be cancelled.',
      },
      load.status === LoadStatus.PAID && {
        code: ErrorCode.INVALID_STATE,
        message: 'Paid loads cannot be cancelled.',
      }
    ),
  };
}
