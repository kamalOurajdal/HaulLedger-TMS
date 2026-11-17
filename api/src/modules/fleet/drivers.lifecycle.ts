import { TripStatus } from '../trips/trips.enums.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { DriverStatus } from './fleet.enums.js';
import {
  retainedSettlementWhere,
  retainedPerDiemWhere,
} from '../settlements/settlements.retention.js';
import {
  retainedExpenseWhere,
  retainedFuelWhere,
  retainedAdjustmentWhere,
} from '../expenses/expenses.retention.js';
import { retainedTripWhere } from '../trips/trips.retention.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
export const driverLifecycleInclude = {
  _count: {
    select: {
      earnings: true,
      trip_driver: { where: retainedTripWhere },
      expense_driver: { where: retainedExpenseWhere },
      driverExpenseAdjustment_driver: { where: retainedAdjustmentWhere },
      fuelTransaction_driver: { where: retainedFuelWhere },
      driverSettlement_driver: { where: retainedSettlementWhere },
      perDiemEntry_driver: { where: retainedPerDiemWhere },
    },
  },
  trip_driver: {
    where: {
      status: {
        in: [TripStatus.PLANNED, TripStatus.DISPATCHED, TripStatus.IN_PROGRESS],
      },
    },
    select: { id: true, tripNumber: true },
    take: 1,
  },
} satisfies Prisma.DriverInclude;
type Record = Prisma.DriverGetPayload<{
  include: typeof driverLifecycleInclude;
}>;
export function driverLifecycle(row: Record) {
  const trip = row.trip_driver[0];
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
        row._count.earnings,
        ErrorCode.COMPENSATION_HISTORY,
        'This driver has earned compensation. Deactivate the driver to retain pay history.',
      ),
      dependency(
        row._count.trip_driver,
        ErrorCode.TRIPS_HISTORY,
        'active trips or trips with retained history reference this driver. Deactivate it to retain history.',
      ),
      dependency(
        row._count.expense_driver,
        ErrorCode.EXPENSES_HISTORY,
        'active expenses or protected costs reference this driver. Deactivate it to retain history.',
      ),
      dependency(
        row._count.driverExpenseAdjustment_driver,
        ErrorCode.DRIVER_ADJUSTMENTS_HISTORY,
        'active or settled driver adjustments reference this driver. Deactivate it to retain history.',
      ),
      dependency(
        row._count.fuelTransaction_driver,
        ErrorCode.FUEL_PURCHASES_HISTORY,
        'active fuel purchases or protected fuel records reference this driver. Deactivate it to retain history.',
      ),
      dependency(
        row._count.driverSettlement_driver,
        ErrorCode.SETTLEMENTS_HISTORY,
        'active drafts or finalized settlements reference this driver. Deactivate it to retain history.',
      ),
      dependency(
        row._count.perDiemEntry_driver,
        ErrorCode.PER_DIEMS_HISTORY,
        'active or protected per diems reference this driver. Deactivate it to retain history.',
      ),
    ),
    ...(row.status !== DriverStatus.INACTIVE
      ? { deactivate: availability }
      : {}),
    ...(row.status !== DriverStatus.ACTIVE ? { activate: availability } : {}),
  };
}
