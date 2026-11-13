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
      trip: true,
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
  const onTrip = load.tripLoad_load.length > 0 && {
    code: ErrorCode.ACTIVE_TRIP_ASSIGNMENT,
    message: `Remove this load from its trip before deleting or cancelling it.`,
  };

  return {
    delete: eligibility(
      onTrip,
  
      dependency(
        load._count.invoiceLineItem_load,
        ErrorCode.INVOICE_HISTORY,
        'This load is linked to an invoice. Remove it from invoices before deleting it. Loads with issued invoices must be kept.',
      ),
  
      dependency(
        load._count.settlementLineItem_load,
        ErrorCode.SETTLEMENT_HISTORY,
        'This load is included in a settlement and cannot be deleted while its payment records are retained. Remove it from the settlement before deleting it.',
      ),
    ),
  
    cancel: eligibility(
      onTrip,
  
      load.status === LoadStatus.CANCELLED && {
        code: ErrorCode.INVALID_STATE,
        message: 'This load has already been cancelled.',
      },

      dependency(
        load._count.invoiceLineItem_load,
        ErrorCode.INVOICE_HISTORY,
        'This load is linked to an invoice. Remove it from invoices before cancelling it. Loads with issued invoices must be kept.',
      ),

      dependency(
        load._count.settlementLineItem_load,
        ErrorCode.SETTLEMENT_HISTORY,
        'This load is included in a settlement and cannot be cancelled while its payment records are retained. Remove it from the settlement before cancelling it.',
      ),
    ),
  };
}
