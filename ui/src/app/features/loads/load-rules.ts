import { Load, LoadStatus } from './loads.models';
import { TripLoadStatus, TripStatus } from '../trips/trips.models';

export const canEditLoad = (load: Load) =>
  ![LoadStatus.INVOICED, LoadStatus.PAID].includes(load.status);

export const canAssignLoad = (load: Load) =>
  !load.assignment && [LoadStatus.DRAFT, LoadStatus.AVAILABLE].includes(load.status);

export function canRemoveLoad(load: Load) {
  const link = load.assignment;
  return (
    !!link?.tripId &&
    !!link.trip &&
    link.trip.id === link.tripId &&
    [
      TripStatus.PLANNED,
      TripStatus.IN_PROGRESS,
      TripStatus.COMPLETED,
      TripStatus.CANCELLED,
    ].includes(link.trip.status) &&
    link.status !== TripLoadStatus.REMOVED
  );
}

export const canInvoiceLoad = (load: Load) => load.status === LoadStatus.DELIVERED;
