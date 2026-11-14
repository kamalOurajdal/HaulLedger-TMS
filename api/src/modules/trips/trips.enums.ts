import { TripStatus } from '../../generated/prisma/enums.js';
export { TripLoadStatus, TripStatus } from '../../generated/prisma/enums.js';
export const activeTripStatuses: TripStatus[] = [
  TripStatus.PLANNED,
  TripStatus.DISPATCHED,
  TripStatus.IN_PROGRESS,
];

export enum TripScope {
  AVAILABLE = 'available'
}