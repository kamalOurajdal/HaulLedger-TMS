import { Prisma } from '../../generated/prisma/client.js';
import {
  activeTripStatuses,
  TripLoadStatus,
  TripStatus,
} from './trips.enums.js';
export const activeTrip = {
  status: { in: activeTripStatuses },
} satisfies Prisma.TripWhereInput;
export const executingTrip = {
  status: TripStatus.IN_PROGRESS,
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
  _count: {
    select: {
      tripLoad_trip: { where: { status: { not: TripLoadStatus.REMOVED } } },
    },
  },
} satisfies Prisma.TripInclude;
