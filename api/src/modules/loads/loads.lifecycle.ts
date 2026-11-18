import {
  earningLifecycleInclude,
  earningRemovalEligibility,
} from '../fleet/driver-earnings.lifecycle.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { LoadStatus } from './loads.enums.js';
import { retainedInvoiceWhere } from '../invoices/invoices.retention.js';
import { retainedSettlementWhere } from '../settlements/settlements.retention.js';
import { retainedDocumentWhere } from '../documents/documents.retention.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';

export const loadLifecycleInclude = {
  earnings: { include: earningLifecycleInclude },
  tripLoad_load: {
    include: {
      trip: true,
    },
  },
  _count: {
    select: {
      earnings: true,
      expense_load: true,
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
  return {
    changeAssignment: eligibility(
      ...earningRemovalEligibility(load.earnings).reasons,
      (load._count.invoiceLineItem_load > 0 ||
        load.status === LoadStatus.INVOICED) && {
        code: ErrorCode.INVOICE_HISTORY,
        message:
          'This load is linked to an invoice. Correct or remove its invoice before changing its status, delivery date, commercial terms, or assignment.',
      },
      (load._count.settlementLineItem_load > 0 ||
        load.status === LoadStatus.PAID) && {
        code: ErrorCode.SETTLEMENT_HISTORY,
        message:
          'This load has settlement or payment history. Correct or release its settlement before changing its status, delivery date, commercial terms, or assignment.',
      },
    ),
    delete: eligibility(
      // Every expense is a retained ledger cost, even when it has no driver adjustment.
      dependency(
        load._count.expense_load,
        ErrorCode.EXPENSE_HISTORY,
        'This load has expenses. Explicitly reassign or resolve those expenses before deleting it.',
      ),
      ...earningRemovalEligibility(load.earnings).reasons,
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
      ...earningRemovalEligibility(load.earnings).reasons,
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
