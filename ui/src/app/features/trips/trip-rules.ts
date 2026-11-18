import { Trip, TripLoadStatus, TripStatus } from './trips.models';

export const canAssignTrip = (trip: Trip) =>
  [TripStatus.PLANNED, TripStatus.IN_PROGRESS].includes(trip.status);
export const canEditTrip = (trip: Trip) => Object.values(TripStatus).includes(trip.status);
export const removableTripLoads = (trip: Trip) =>
  Object.values(TripStatus).includes(trip.status)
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
    ['AVAILABLE', 'ASSIGNED', 'IN_TRANSIT'].includes(trip.truck.status) &&
    !trip.truck.deletedAt &&
    (!trip.trailerId ||
      (trip.trailer?.id === trip.trailerId &&
        ['AVAILABLE', 'ASSIGNED', 'IN_TRANSIT'].includes(trip.trailer.status) &&
        !trip.trailer.deletedAt))
  );
}
export const canStartTrip = (trip: Trip) => trip.status === TripStatus.PLANNED && assetsReady(trip);
export const canCompleteTrip = (trip: Trip) =>
  trip.status === TripStatus.IN_PROGRESS &&
  !!trip.truckId &&
  !!trip.driverId &&
  !!trip.startDate &&
  trip.startOdometer != null;
