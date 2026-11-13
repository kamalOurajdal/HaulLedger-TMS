import { TripStatus } from '../trips/trips.models';
import { Load, LoadStatus } from './loads.models';

export const canEditLoad = (load: Load) =>
  [LoadStatus.DRAFT, LoadStatus.AVAILABLE, LoadStatus.DISPATCHED].includes(load.status);

export const canAssignLoad = (load: Load) =>
  [LoadStatus.DRAFT, LoadStatus.AVAILABLE].includes(load.status);

export function canRemoveLoad(load: Load) {
  const link = load.assignment;
  return (
    !!link?.tripId &&
    !!link.trip
    // !link.trip.deletedAt &&
    // link.trip.id === link.tripId &&
    // [
    //   TripStatus.PLANNED,
    //   TripStatus.DISPATCHED,
    //   TripStatus.IN_PROGRESS,
    //   TripStatus.COMPLETED,
    //   TripStatus.CANCELLED,
    // ].includes(link.trip.status) &&
    // ![LoadStatus.INVOICED, LoadStatus.PAID].includes(load.status) &&
    // (load.status !== LoadStatus.DELIVERED || load.canInvoice !== false)
  );
}

export const canInvoiceLoad = (load: Load) => load.status === LoadStatus.DELIVERED;
