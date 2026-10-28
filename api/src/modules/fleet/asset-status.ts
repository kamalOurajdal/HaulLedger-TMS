import { invariant } from '../../common/domain/domain-error.js';
import type { Transaction } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { TripStatus } from '../trips/trips.enums.js';
export async function assertAssetStatus(
  tx: Transaction,
  a: Actor,
  key: 'truckId' | 'trailerId' | 'driverId',
  id: string,
  status?: string,
) {
  if (!status) return;
  const trip = await tx.trip.findFirst({
    where: {
      companyId: a.companyId,
      [key]: id,
      status: {
        in: [TripStatus.PLANNED, TripStatus.DISPATCHED, TripStatus.IN_PROGRESS],
      },
    },
  });
  invariant(
    !trip,
    'ACTIVE_ASSIGNMENT',
    'Change the active trip before changing asset availability.',
  );
}
