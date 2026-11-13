import { TripStatus, TripLoadStatus } from './trips.enums.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { retainedDocumentWhere } from '../documents/documents.retention.js';
import { retainedPerDiemWhere } from '../settlements/settlements.retention.js';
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
      document_trip: { where: retainedDocumentWhere },
    },
  },
  tripLoad_trip: {
    include: {
      load: {
        include: {
          customer: true,
          loadStop_load: { orderBy: { sequence: 'asc' } },
        },
      },
    },
  },
} satisfies Prisma.TripInclude;
type LifecycleTrip = Prisma.TripGetPayload<{
  include: typeof tripLifecycleInclude;
}>;
export function tripLifecycle(trip: LifecycleTrip) {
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
