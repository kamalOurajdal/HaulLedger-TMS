import { TripStatus } from '../../generated/prisma/enums.js';
// Reuse the database enums so API validation and persisted values stay aligned.
export {
  MileageSource,
  MovementType,
  TripLoadStatus,
  TripStatus,
  TripStopType,
} from '../../generated/prisma/enums.js';

export enum ManualTripStopType {
  FUEL = 'FUEL',
  BREAK = 'BREAK',
  OTHER = 'OTHER',
}

export const activeTripStatuses: TripStatus[] = [
  TripStatus.PLANNED,
  TripStatus.DISPATCHED,
  TripStatus.IN_PROGRESS,
];

export enum TripStopStatus {
  COMPLETED = 'COMPLETED',
}
