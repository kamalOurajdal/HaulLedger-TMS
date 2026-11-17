import {
  earningLifecycleInclude,
  earningRemovalEligibility,
} from '../fleet/driver-earnings.lifecycle.js';
import { TripStatus, TripLoadStatus } from './trips.enums.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { retainedInvoiceWhere } from '../invoices/invoices.retention.js';
import {
  protectedAdjustmentWhere,
  retainedPerDiemWhere,
  retainedSettlementWhere,
} from '../settlements/settlements.retention.js';
import {
  retainedExpenseWhere,
  retainedFuelWhere,
} from '../expenses/expenses.retention.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';

export const tripLifecycleInclude = {
  earnings: { include: earningLifecycleInclude },
  _count: {
    select: {
      earnings: true,
      expense_trip: { where: retainedExpenseWhere },
      fuelTransaction_trip: {
        where: {
          OR: [
            retainedFuelWhere,
            {
              expense: {
                driverExpenseAdjustment_expense: {
                  some: protectedAdjustmentWhere,
                },
              },
            },
          ],
        },
      },
      perDiemEntry_trip: { where: retainedPerDiemWhere },
    },
  },
  tripLoad_trip: {
    include: {
      load: {
        include: {
          customer: true,
          loadStop_load: { orderBy: { sequence: 'asc' } },
          _count: {
            select: {
              invoiceLineItem_load: {
                where: { invoice: retainedInvoiceWhere },
              },
              settlementLineItem_load: {
                where: { settlement: retainedSettlementWhere },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.TripInclude;
type LifecycleTrip = Prisma.TripGetPayload<{
  include: typeof tripLifecycleInclude;
}>;
export function tripLifecycle(trip: LifecycleTrip) {
  const history = trip.tripLoad_trip.filter(
    (link) =>
      link.status !== TripLoadStatus.REMOVED ||
      link.executionStartedAt !== null,
  );
  // Retained references protect actual assignments, not discarded planning links.
  const invoicedLoads = history.filter(
    (link) => link.load._count.invoiceLineItem_load > 0,
  ).length;

  // Check if the trip has any settled loads
  const settledLoads = history.filter(
    (link) => link.load._count.settlementLineItem_load > 0,
  ).length;

  return {
    delete: eligibility(
      ...earningRemovalEligibility(trip.earnings).reasons,
      dependency(
        trip._count.expense_trip,
        ErrorCode.EXPENSE_HISTORY,
        'expense(s) are associated with this trip. Remove them before deleting it.',
      ),
      dependency(
        trip._count.fuelTransaction_trip,
        ErrorCode.FUEL_HISTORY,
        'fuel purchase(s) are associated with this trip. Remove them before deleting it.',
      ),
      dependency(
        trip._count.perDiemEntry_trip,
        ErrorCode.COMPENSATION_HISTORY,
        'per diem entry(ies) are associated with this trip. Remove them before deleting it.',
      ),
      dependency(
        invoicedLoads,
        ErrorCode.INVOICE_HISTORY,
        'load(s) are invoiced or paid. Remove them from the invoice before deleting this trip.',
      ),
      dependency(
        settledLoads,
        ErrorCode.SETTLEMENT_HISTORY,
        'load(s) are on a settlement. Remove them from the settlement before deleting this trip.',
      ),
    ),
    cancel: eligibility(
      trip.status === TripStatus.CANCELLED && {
        code: ErrorCode.INVALID_STATE,
        message: 'This trip has already been cancelled.',
      },
      dependency(
        trip._count.expense_trip,
        ErrorCode.EXPENSE_HISTORY,
        'Remove or reassign the expenses on this trip before cancelling it.',
      ),
      dependency(
        trip._count.fuelTransaction_trip,
        ErrorCode.FUEL_HISTORY,
        'Remove or reassign the fuel purchases on this trip before cancelling it.',
      ),
      dependency(
        trip._count.perDiemEntry_trip,
        ErrorCode.COMPENSATION_HISTORY,
        'Remove the per diem entries on this trip before cancelling it.',
      ),
    ),
  };
}
