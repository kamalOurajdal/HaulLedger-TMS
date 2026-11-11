import { LoadStatus } from '../loads/loads.models';
import { TrailerStatus } from '../trailers/trailers.models';
import { Trip, TripLoad, TripLoadStatus, TripStatus } from './trips.models';

const live = (trip: Trip) => !trip.deletedAt;
export const canAssignTrip = (trip: Trip) =>
  live(trip) && [TripStatus.PLANNED, TripStatus.DISPATCHED].includes(trip.status);
export const canEditTrip = (trip: Trip) =>
  live(trip) &&
  [TripStatus.PLANNED, TripStatus.DISPATCHED, TripStatus.IN_PROGRESS].includes(trip.status);
export const removableTripLoads = (trip: Trip) =>
  canAssignTrip(trip)
    ? (trip.tripLoad_trip ?? []).filter(
        (link) =>
          !!link.loadId &&
          [TripLoadStatus.ASSIGNED, TripLoadStatus.DISPATCHED, TripLoadStatus.IN_PROGRESS].includes(
            link.status,
          ),
      )
    : [];

function assetsReady(trip: Trip) {
  // A trailer is optional (e.g. power-only trips). Validate it when assigned.
  return (
    !!trip.driverId &&
    !!trip.truckId &&
    trip.driver?.id === trip.driverId &&
    trip.driver.status === 'ACTIVE' &&
    !trip.driver.deletedAt &&
    trip.truck?.id === trip.truckId &&
    trip.truck.status === 'AVAILABLE' &&
    !trip.truck.deletedAt &&
    (!trip.trailerId ||
      (trip.trailer?.id === trip.trailerId &&
        trip.trailer.status === TrailerStatus.AVAILABLE &&
        !trip.trailer.deletedAt))
  );
}
function validLinks(trip: Trip, valid: (link: TripLoad) => boolean) {
  // Unknown relationships are not treated as a verified empty/deadhead trip.
  return (
    !!trip.tripLoad_trip &&
    trip.tripLoad_trip.every(
      (link) =>
        link.status === TripLoadStatus.REMOVED ||
        (!!link.loadId &&
          link.tripId === trip.id &&
          !!link.load &&
          !link.load.deletedAt &&
          valid(link)),
    )
  );
}
export const canStartTrip = (trip: Trip) =>
  canAssignTrip(trip) &&
  assetsReady(trip) &&
  validLinks(
    trip,
    (link) =>
      [TripLoadStatus.ASSIGNED, TripLoadStatus.DISPATCHED].includes(link.status) &&
      !!link.load &&
      [LoadStatus.DISPATCHED, LoadStatus.PICKED_UP].includes(link.load.status),
  );
export const canDispatchTrip = (trip: Trip) =>
  trip.status === TripStatus.PLANNED && canStartTrip(trip);
export const canCompleteTrip = (trip: Trip) =>
  live(trip) &&
  trip.status === TripStatus.IN_PROGRESS &&
  !!trip.truckId &&
  !!trip.driverId &&
  !!trip.startDate &&
  trip.startOdometer != null &&
  validLinks(
    trip,
    (link) =>
      !!link.load &&
      ((link.status === TripLoadStatus.IN_PROGRESS &&
        [LoadStatus.DISPATCHED, LoadStatus.PICKED_UP, LoadStatus.IN_TRANSIT].includes(
          link.load.status,
        )) ||
        (link.status === TripLoadStatus.COMPLETED &&
          [LoadStatus.DELIVERED, LoadStatus.INVOICED, LoadStatus.PAID].includes(link.load.status))),
  );
