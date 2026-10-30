import { ErrorCode } from '../../common/domain/error-code.js';
import { invariant } from '../../common/domain/domain-error.js';
import type { Transaction } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { TripStatus } from '../trips/trips.enums.js';
import type { AssetStatus, DriverStatus } from './fleet.enums.js';
export async function assertAssetStatus(
  tx: Transaction,
  a: Actor,
  key: 'truckId' | 'trailerId' | 'driverId',
  id: string,
  status?: AssetStatus | DriverStatus,
) {
  if (!status) return;
  const trip = await tx.trip.findFirst({
    where: {
      companyId: a.companyId,
      deletedAt: null,
      [key]: id,
      status: {
        in: [TripStatus.PLANNED, TripStatus.DISPATCHED, TripStatus.IN_PROGRESS],
      },
    },
  });
  invariant(
    !trip,
    ErrorCode.ACTIVE_ASSIGNMENT,
    'Change the active trip before changing asset availability.',
  );
}
