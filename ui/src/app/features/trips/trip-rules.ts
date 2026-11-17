import { LoadStatus } from '../loads/loads.models';
import { TrailerStatus } from '../trailers/trailers.models';
import { Trip, TripLoad, TripLoadStatus, TripStatus } from './trips.models';

export const canAssignTrip = (trip: Trip) =>
  [
    TripStatus.PLANNED,
    TripStatus.DISPATCHED,
    TripStatus.IN_PROGRESS,
    TripStatus.COMPLETED,
  ].includes(trip.status);
export const canEditTrip = (trip: Trip) => Object.values(TripStatus).includes(trip.status);
export const canReopenTrip = (trip: Trip) => trip.status === TripStatus.COMPLETED;
export const removableTripLoads = (trip: Trip) =>
  canAssignTrip(trip)
    ? (trip.tripLoad_trip ?? []).filter(
        (link) =>
          !!link.loadId &&
          [
            TripLoadStatus.ASSIGNED,
            TripLoadStatus.DISPATCHED,
            TripLoadStatus.IN_PROGRESS,
            TripLoadStatus.COMPLETED,
          ].includes(link.status),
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
        (!!link.loadId && link.tripId === trip.id && !!link.load && valid(link)),
    )
  );
}
export const canStartTrip = (trip: Trip) =>
  [TripStatus.PLANNED, TripStatus.DISPATCHED].includes(trip.status) &&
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
  trip.status === TripStatus.IN_PROGRESS &&
  !!trip.truckId &&
  !!trip.driverId &&
  !!trip.startDate &&
  trip.startOdometer != null;
