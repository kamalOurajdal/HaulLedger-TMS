import { Load, LoadStatus } from './loads.models';
import { TripLoadStatus, TripStatus } from '../trips/trips.models';

export const canEditLoad = (load: Load) =>
  [LoadStatus.DRAFT, LoadStatus.AVAILABLE, LoadStatus.DISPATCHED].includes(load.status);

export const canAssignLoad = (load: Load) =>
  !load.assignment &&
  [LoadStatus.DRAFT, LoadStatus.AVAILABLE, LoadStatus.DELIVERED].includes(load.status);

export function canRemoveLoad(load: Load) {
  const link = load.assignment;
  return (
    !!link?.tripId &&
    !!link.trip &&
    link.trip.id === link.tripId &&
    [
      TripStatus.PLANNED,
      TripStatus.DISPATCHED,
      TripStatus.IN_PROGRESS,
      TripStatus.COMPLETED,
    ].includes(link.trip.status) &&
    link.status !== TripLoadStatus.REMOVED
  );
}

export const canInvoiceLoad = (load: Load) => load.status === LoadStatus.DELIVERED;
