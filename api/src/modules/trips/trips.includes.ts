import { Prisma } from '../../generated/prisma/client.js';
import { activeTripStatuses } from './trips.enums.js';
export const activeTrip = {
  status: { in: activeTripStatuses },
} satisfies Prisma.TripWhereInput;
export const tripAssets = {
  truck: true,
  trailer: true,
  driver: true,
} satisfies Prisma.TripInclude;
export const tripNumber = {
  select: { id: true, tripNumber: true },
} satisfies Prisma.TripDefaultArgs;
export const tripInclude = {
  ...tripAssets,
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
  tripStop_trip: { orderBy: { plannedSequence: 'asc' } },
  tripSegment_trip: { include: { tripSegmentLoad_tripSegment: true } },
} satisfies Prisma.TripInclude;
