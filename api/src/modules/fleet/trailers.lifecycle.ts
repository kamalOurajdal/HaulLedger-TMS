import { TripStatus } from '../trips/trips.enums.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { AssetStatus } from './fleet.enums.js';
import {
  retainedExpenseWhere,
  retainedMaintenanceWhere,
} from '../expenses/expenses.retention.js';
import { retainedTripWhere } from '../trips/trips.retention.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
export const trailerLifecycleInclude = {
  _count: {
    select: {
      trip_trailer: { where: retainedTripWhere },
      expense_trailer: { where: retainedExpenseWhere },
      maintenanceRecord_trailer: { where: retainedMaintenanceWhere },
      maintenanceSchedule_trailer: { where: { deletedAt: null } },
    },
  },
  trip_trailer: {
    where: {
      deletedAt: null,
      status: {
        in: [TripStatus.PLANNED, TripStatus.DISPATCHED, TripStatus.IN_PROGRESS],
      },
    },
    select: { id: true, tripNumber: true },
    take: 1,
  },
} satisfies Prisma.TrailerInclude;
type Record = Prisma.TrailerGetPayload<{
  include: typeof trailerLifecycleInclude;
}>;
export function trailerLifecycle(row: Record) {
  const trip = row.trip_trailer[0];
  const availability = eligibility(
    !!trip && {
      code: ErrorCode.ACTIVE_TRIP_ASSIGNMENT,
      message: `Resolve Trip ${trip.tripNumber} before changing availability.`,
      href: `/trips/${trip.id}`,
    },
  );
  return {
    delete: eligibility(
      dependency(
        row._count.trip_trailer,
        ErrorCode.TRIPS_HISTORY,
        'active trips or trips with retained history reference this trailer. Deactivate it to retain history.',
      ),
      dependency(
        row._count.expense_trailer,
        ErrorCode.EXPENSES_HISTORY,
        'active expenses or protected costs reference this trailer. Deactivate it to retain history.',
      ),
      dependency(
        row._count.maintenanceRecord_trailer,
        ErrorCode.MAINTENANCE_RECORDS_HISTORY,
        'active maintenance records or protected service history reference this trailer. Deactivate it to retain history.',
      ),
      dependency(
        row._count.maintenanceSchedule_trailer,
        ErrorCode.MAINTENANCE_SCHEDULES_HISTORY,
        'maintenance schedules reference this trailer. Deactivate it to retain history.',
      ),
    ),
    ...(row.status !== AssetStatus.OUT_OF_SERVICE
      ? { deactivate: availability }
      : {}),
    ...(row.status !== AssetStatus.AVAILABLE ? { activate: availability } : {}),
  };
}
