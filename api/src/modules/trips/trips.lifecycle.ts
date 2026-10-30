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
  const started =
    trip.startedAt ||
    trip.endDate ||
    trip.startOdometer !== null ||
    trip.endOdometer !== null ||
    isOneOf(trip.status, [TripStatus.IN_PROGRESS, TripStatus.COMPLETED]);
  return {
    delete: eligibility(
      !!started && {
        code: ErrorCode.EXECUTION_HISTORY,
        message:
          'This trip was started or has actual odometer history. Cancel an active trip to preserve its costs and mileage.',
      },
      dependency(
        trip.tripLoad_trip.filter(
          (link) => link.status !== TripLoadStatus.REMOVED,
        ).length,
        ErrorCode.ACTIVE_LOAD_ASSIGNMENTS,
        'load assignment(s) must be removed before deleting. Cancel the trip to release uncompleted loads.',
      ),
      trip.tripLoad_trip.some((link) => link.executionStartedAt) && {
        code: ErrorCode.LOAD_EXECUTION_HISTORY,
        message: 'Executed load assignments must be retained.',
      },
      dependency(
        trip._count.expense_trip,
        ErrorCode.EXPENSE_HISTORY,
        'active or protected expense(s) reference this trip. Correct or reassign erroneous costs through Expenses; otherwise retain the trip.',
      ),
      dependency(
        trip._count.fuelTransaction_trip,
        ErrorCode.FUEL_HISTORY,
        'active or protected fuel purchase(s) reference this trip. Cancel instead to preserve these costs.',
      ),
      dependency(
        trip._count.perDiemEntry_trip,
        ErrorCode.COMPENSATION_HISTORY,
        'active or protected per diem entry/entries reference this trip.',
      ),
      dependency(
        trip._count.document_trip,
        ErrorCode.DOCUMENT_HISTORY,
        'active or protected document(s) reference this trip. Remove disposable documents first; retain required evidence.',
      ),
    ),
    ...(isOneOf(trip.status, [
      TripStatus.PLANNED,
      TripStatus.DISPATCHED,
      TripStatus.IN_PROGRESS,
    ])
      ? { cancel: eligibility() }
      : {}),
  };
}
