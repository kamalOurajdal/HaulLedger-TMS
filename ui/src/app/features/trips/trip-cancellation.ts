import { Trip, TripStatus } from './trips.models';

export const canCancelTrip = (trip: Trip) =>
  !trip.deletedAt &&
  [TripStatus.PLANNED, TripStatus.DISPATCHED, TripStatus.IN_PROGRESS].includes(trip.status);
export const tripHasStarted = (trip: Trip) =>
  !!trip.startedAt || trip.startOdometer != null || trip.status === TripStatus.IN_PROGRESS;

export function tripCancellationValidation(trip: Trip, endDate: string, end: number | null) {
  if (!endDate || end == null) return 'Enter an end date and end odometer.';
  if (
    !Number.isFinite(end) ||
    end < Number(trip.startOdometer) ||
    !/^(0|[1-9][0-9]{0,9})(\.[0-9]{1,2})?$/.test(String(end))
  )
    return 'End odometer must be at least the start reading, with at most two decimal places.';
  if (
    !Number.isFinite(new Date(endDate).getTime()) ||
    new Date(endDate) < new Date(trip.startDate!)
  )
    return 'End date must be on or after the trip start date.';
  return '';
}
