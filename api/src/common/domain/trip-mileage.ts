import { TripStatus } from '../../modules/trips/trips.enums.js';
import { decimal, type DecimalValue } from './money.js';

export interface TripMileage {
  status?: TripStatus;
  truckId?: string | null;
  startOdometer?: DecimalValue | null;
  endOdometer?: DecimalValue | null;
  deadheadMiles?: DecimalValue | null;
}

/** Only completed trips contribute measured mileage; retained completion values are provisional in every other status. */
export function calculateTripMiles(trip: TripMileage) {
  if (
    !trip.status ||
    trip.status !== TripStatus.COMPLETED ||
    trip.startOdometer == null ||
    trip.endOdometer == null
  )
    return null;
  const start = decimal(trip.startOdometer),
    end = decimal(trip.endOdometer);
  if (!start.isFinite() || !end.isFinite() || start.lt(0) || end.lt(start))
    return null;
  return end.minus(start);
}

/** Union measured intervals per truck so overlapping historical trips cannot inflate mileage. */
export function fleetMiles(trips: TripMileage[]) {
  const trucks = new Map<
    string,
    { start: ReturnType<typeof decimal>; end: ReturnType<typeof decimal> }[]
  >();
  for (const trip of trips) {
    if (!trip.truckId || calculateTripMiles(trip) === null) continue;
    const intervals = trucks.get(trip.truckId) ?? [];
    intervals.push({
      start: decimal(trip.startOdometer!),
      end: decimal(trip.endOdometer!),
    });
    trucks.set(trip.truckId, intervals);
  }
  let miles = decimal(0);
  for (const intervals of trucks.values()) {
    intervals.sort((a, b) => a.start.comparedTo(b.start));
    let previousEnd = decimal(0);
    for (const { start, end } of intervals) {
      const from = start.gt(previousEnd) ? start : previousEnd;
      if (end.gt(from)) miles = miles.plus(end.minus(from));
      if (end.gt(previousEnd)) previousEnd = end;
    }
  }
  return miles;
}

/** Missing deadhead is unknown, never zero; reopened completion values are provisional. */
export function tripMileageSummary(trip: TripMileage) {
  const actualMiles = calculateTripMiles(trip);
  const deadheadMiles =
    trip.deadheadMiles == null ? null : decimal(trip.deadheadMiles);
  const known = actualMiles !== null && deadheadMiles !== null;
  return {
    actualMiles,
    deadheadMiles,
    loadedMiles: known ? actualMiles.minus(deadheadMiles) : null,
    deadheadPercentage:
      known && actualMiles.gt(0)
        ? deadheadMiles.div(actualMiles).times(100)
        : null,
  };
}

/** Report totals only when every measured trip has a manually confirmed value. */
export function fleetDeadheadSummary(trips: TripMileage[]) {
  const measured = trips
    .map(tripMileageSummary)
    .filter((t) => t.actualMiles !== null);
  const complete =
    measured.length > 0 && measured.every((t) => t.deadheadMiles !== null);
  const actual = measured.reduce((n, t) => n.plus(t.actualMiles!), decimal(0));
  const deadhead = complete
    ? measured.reduce((n, t) => n.plus(t.deadheadMiles!), decimal(0))
    : null;
  return {
    deadheadMiles: deadhead,
    loadedMiles: deadhead === null ? null : actual.minus(deadhead),
    deadheadPercentage:
      deadhead !== null && actual.gt(0)
        ? deadhead.div(actual).times(100)
        : null,
    tripsMissingDeadhead: measured.filter((t) => t.deadheadMiles === null)
      .length,
  };
}
