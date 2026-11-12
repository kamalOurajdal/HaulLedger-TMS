import { TripStatus } from '../trips/trips.models';
import { Load, LoadStatus } from './loads.models';

const live = (load: Load) => !load.deletedAt;

export const canEditLoad = (load: Load) =>
  [LoadStatus.DRAFT, LoadStatus.AVAILABLE, LoadStatus.DISPATCHED].includes(load.status);

export const canAssignLoad = (load: Load) =>
  [LoadStatus.DRAFT, LoadStatus.AVAILABLE].includes(load.status);

export function canRemoveLoad(load: Load) {
  const link = load.assignment;
  return (
    live(load) &&
    !!link?.tripId &&
    !!link.trip &&
    !link.trip.deletedAt &&
    link.trip.id === link.tripId &&
    [TripStatus.PLANNED, TripStatus.DISPATCHED].includes(link.trip.status)
  );
}

export const canInvoiceLoad = (load: Load) => load.status === LoadStatus.DELIVERED;
