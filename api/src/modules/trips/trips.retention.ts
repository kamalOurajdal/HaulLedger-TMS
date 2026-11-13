import type { Prisma } from '../../generated/prisma/client.js';

// Trips are deleted permanently, so every remaining trip is retained history.
export const retainedTripWhere: Prisma.TripWhereInput = {};
