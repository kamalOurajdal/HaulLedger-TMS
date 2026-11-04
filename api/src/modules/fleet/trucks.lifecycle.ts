import { TripStatus } from '../trips/trips.enums.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { AssetStatus } from './fleet.enums.js';
import {
  retainedExpenseWhere,
  retainedFuelWhere,
  retainedMaintenanceWhere,
} from '../expenses/expenses.retention.js';
import { retainedTripWhere } from '../trips/trips.retention.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
export const truckLifecycleInclude = {
  _count: {
    select: {
      trip_truck: { where: retainedTripWhere },
      expense_truck: { where: retainedExpenseWhere },
      fuelTransaction_truck: { where: retainedFuelWhere },
      maintenanceRecord_truck: { where: retainedMaintenanceWhere },
      maintenanceSchedule_truck: { where: { deletedAt: null } },
    },
  },
  trip_truck: {
    where: {
      deletedAt: null,
      status: {
        in: [TripStatus.PLANNED, TripStatus.DISPATCHED, TripStatus.IN_PROGRESS],
      },
    },
    select: { id: true, tripNumber: true },
    take: 1,
  },
} satisfies Prisma.TruckInclude;
type Record = Prisma.TruckGetPayload<{ include: typeof truckLifecycleInclude }>;
export function truckLifecycle(row: Record) {
  const trip = row.trip_truck[0];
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
        row._count.trip_truck,
        ErrorCode.TRIPS_HISTORY,
        'active trips or trips with retained history reference this truck. Deactivate it to retain history.',
      ),
      dependency(
        row._count.expense_truck,
        ErrorCode.EXPENSES_HISTORY,
        'active expenses or protected costs reference this truck. Deactivate it to retain history.',
      ),
      dependency(
        row._count.fuelTransaction_truck,
        ErrorCode.FUEL_PURCHASES_HISTORY,
        'active fuel purchases or protected fuel records reference this truck. Deactivate it to retain history.',
      ),
      dependency(
        row._count.maintenanceRecord_truck,
        ErrorCode.MAINTENANCE_RECORDS_HISTORY,
        'active maintenance records or protected service history reference this truck. Deactivate it to retain history.',
      ),
      dependency(
        row._count.maintenanceSchedule_truck,
        ErrorCode.MAINTENANCE_SCHEDULES_HISTORY,
        'maintenance schedules reference this truck. Deactivate it to retain history.',
      ),
    ),
    ...(row.status !== AssetStatus.OUT_OF_SERVICE
      ? { deactivate: availability }
      : {}),
    ...(row.status !== AssetStatus.AVAILABLE ? { activate: availability } : {}),
  };
}
