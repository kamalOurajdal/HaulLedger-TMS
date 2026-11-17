import { TripStatus } from '../../generated/prisma/enums.js';
export { TripLoadStatus, TripStatus } from '../../generated/prisma/enums.js';
export const activeTripStatuses: TripStatus[] = [
  // TripStatus.PLANNED,
  // TripStatus.DISPATCHED,
  TripStatus.IN_PROGRESS,
];
export const assignableTripStatuses = [
  ...activeTripStatuses,
  TripStatus.COMPLETED,
];

export enum TripScope {
  AVAILABLE = 'available',
}
export enum TripLoadOutcome {
  DELIVERED = 'DELIVERED',
  NOT_PICKED_UP = 'NOT_PICKED_UP',
}
