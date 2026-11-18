import type { Transaction } from '../../database/prisma.service.js';

/** A correction may lower an erroneous live reading, but never later retained observations. */
export async function minimumTruckOdometer(
  tx: Transaction,
  companyId: string,
  truckId: string,
  exceptTripId?: string,
) {
  const [trips, active, fuel, maintenance] = await Promise.all([
    tx.trip.aggregate({
      where: {
        companyId,
        truckId,
        status: 'COMPLETED',
        ...(exceptTripId ? { id: { not: exceptTripId } } : {}),
      },
      _max: { startOdometer: true, endOdometer: true },
    }),
    tx.trip.aggregate({
      where: {
        companyId,
        truckId,
        status: 'IN_PROGRESS',
        ...(exceptTripId ? { id: { not: exceptTripId } } : {}),
      },
      _max: { startOdometer: true },
    }),
    tx.fuelTransaction.aggregate({
      where: { companyId, truckId, deletedAt: null },
      _max: { odometer: true },
    }),
    tx.maintenanceRecord.aggregate({
      where: { companyId, truckId, deletedAt: null },
      _max: { odometer: true },
    }),
  ]);
  const values = [
    trips._max.startOdometer,
    trips._max.endOdometer,
    active._max.startOdometer,
    fuel._max.odometer,
    maintenance._max.odometer,
  ].filter((value) => value !== null);
  return values.reduce<(typeof values)[number] | null>(
    (max, value) => (!max || value.gt(max) ? value : max),
    null,
  );
}
