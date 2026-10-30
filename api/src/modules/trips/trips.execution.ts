import { TripLoadStatus, TripStatus } from './trips.enums.js';
import type { Prisma } from '../../generated/prisma/client.js';

export const executedTripLoadWhere: Prisma.TripLoadWhereInput = {
  OR: [
    { executionStartedAt: { not: null } },
    { status: { in: [TripLoadStatus.IN_PROGRESS, TripLoadStatus.COMPLETED] } },
  ],
};
export const executedTripWhere: Prisma.TripWhereInput = {
  OR: [
    { startedAt: { not: null } },
    { endDate: { not: null } },
    { startOdometer: { not: null } },
    { endOdometer: { not: null } },
    { status: { in: [TripStatus.IN_PROGRESS, TripStatus.COMPLETED] } },
    { tripLoad_trip: { some: executedTripLoadWhere } },
  ],
};
