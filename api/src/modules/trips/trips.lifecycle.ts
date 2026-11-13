import { TripStatus } from './trips.enums.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { LoadStatus } from '../loads/loads.enums.js';
import { retainedInvoiceWhere } from '../invoices/invoices.retention.js';
import {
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
  _count: {
    select: {
      expense_trip: { where: retainedExpenseWhere },
      fuelTransaction_trip: { where: retainedFuelWhere },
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
  // Check if the trip has any invoiced or paid loads
  const invoicedLoads = trip.tripLoad_trip.filter(
    (link) =>
      isOneOf(link.load.status, [LoadStatus.INVOICED, LoadStatus.PAID]) ||
      link.load._count.invoiceLineItem_load > 0,
  ).length;

  // Check if the trip has any settled loads
  const settledLoads = trip.tripLoad_trip.filter(
    (link) => link.load._count.settlementLineItem_load > 0,
  ).length;

  return {
    delete: eligibility(
      dependency(
        trip._count.expense_trip,
        ErrorCode.EXPENSE_HISTORY,
        'Remove or reassign the expenses on this trip before deleting it.',
      ),
      dependency(
        trip._count.fuelTransaction_trip,
        ErrorCode.FUEL_HISTORY,
        'Remove or reassign the fuel purchases on this trip before deleting it.',
      ),
      dependency(
        trip._count.perDiemEntry_trip,
        ErrorCode.COMPENSATION_HISTORY,
        'Remove the per diem entries on this trip before deleting it.',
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
