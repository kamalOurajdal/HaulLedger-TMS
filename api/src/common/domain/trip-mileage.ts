import { decimal, type DecimalValue } from './money.js';

export interface TripMileage {
  status?: string;
  truckId?: string;
  startOdometer?: DecimalValue | null;
  endOdometer?: DecimalValue | null;
}

/** Only completed, measured trips have final mileage. */
export function calculateTripMiles(trip: TripMileage) {
  if (
    trip.status !== 'COMPLETED' ||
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
