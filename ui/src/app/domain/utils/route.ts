import { Load, LoadStop } from '../../features/loads/loads.models';
import { TripSegment, TripStop } from '../../features/trips/trips.models';
import { LocationValue } from '../models/domain';
export const locationLabel = (location?: LocationValue | string | null): string =>
  typeof location === 'string'
    ? location
    : location
      ? [location.city, location.state].filter(Boolean).join(', ')
      : '';
export function parseLocation(value: string): LocationValue {
  const [city = '', state = ''] = value.split(',').map((part) => part.trim());
  return { city, state: state.toUpperCase() };
}
export interface SequenceValidation {
  valid: boolean;
  message?: string;
  loadId?: string;
  stopId?: string;
}
/** Validate each customer's requirements within the independent physical route. */
export function validateStopSequence(
  stops: TripStop[],
  loadStops: LoadStop[],
  loads: Pick<Load, 'id' | 'loadNumber'>[],
): SequenceValidation {
  const seen = new Set<string>();
  for (const stop of stops) {
    if (!stop.loadStopId) continue;
    const requirement = loadStops.find((s) => s.id === stop.loadStopId);
    if (!requirement)
      return { valid: false, message: 'A route stop no longer exists.', stopId: stop.id };
    const prior = loadStops.filter(
      (s) => s.loadId === requirement.loadId && s.sequence < requirement.sequence,
    );
    const missing = prior.find((s) => !seen.has(s.id));
    if (missing) {
      const load = loads.find((l) => l.id === requirement.loadId);
      return {
        valid: false,
        loadId: requirement.loadId,
        stopId: stop.id,
        message:
          requirement.type === 'DELIVERY' && missing.type === 'PICKUP'
            ? `Load ${load?.loadNumber || requirement.loadId} must be picked up in ${missing.city} before it can be delivered in ${requirement.city}.`
            : `Load ${load?.loadNumber || requirement.loadId} must visit ${missing.city} before ${requirement.city}.`,
      };
    }
    seen.add(requirement.id);
  }
  return { valid: true };
}
export function estimateRouteMiles(
  from: LocationValue | string,
  to: LocationValue | string,
): number {
  const a = locationLabel(from),
    b = locationLabel(to);
  if (a === b) return 0;
  const known: Record<string, number> = {
    'Milwaukee, WI|Chicago, IL': 92,
    'Chicago, IL|Gary, IN': 30,
    'Gary, IN|Detroit, MI': 250,
    'Detroit, MI|Cleveland, OH': 170,
    'Atlanta, GA|Nashville, TN': 250,
    'Houston, TX|Dallas, TX': 239,
  };
  return (
    known[a + '|' + b] ?? known[b + '|' + a] ?? (a.split(',')[1] === b.split(',')[1] ? 85 : 210)
  );
}
/** Reuse measured legs only when their endpoints still match; never overwrite the actual stop order. */
export function buildTripSegments(
  stops: TripStop[],
  requirements: LoadStop[],
  previous: TripSegment[] = [],
): Pick<
  TripSegment,
  | 'id'
  | 'tripId'
  | 'fromTripStopId'
  | 'toTripStopId'
  | 'plannedMiles'
  | 'actualMiles'
  | 'plannedMilesSource'
  | 'actualMilesSource'
  | 'movementType'
  | 'tripSegmentLoad_tripSegment'
  | 'positioningForLoadId'
>[] {
  const ordered = [...stops].sort((a, b) => a.plannedSequence - b.plannedSequence);
  const onboard = new Set<string>();
  return ordered.slice(0, -1).map((from, index) => {
    const to = ordered[index + 1];
    const requirement = requirements.find((s) => s.id === from.loadStopId);
    if (requirement?.type === 'PICKUP') onboard.add(requirement.loadId);
    if (requirement?.type === 'DELIVERY') {
      const next = requirements
        .filter(
          (s) =>
            s.loadId === requirement.loadId &&
            s.sequence > requirement.sequence &&
            s.type !== 'STOP',
        )
        .sort((a, b) => a.sequence - b.sequence)[0];
      // Freight stays onboard between multiple deliveries; a later pickup starts a new movement.
      if (!next || next.type === 'PICKUP') onboard.delete(requirement.loadId);
    }
    const existing = previous.find((s) => s.fromTripStopId === from.id && s.toTripStopId === to.id);
    const pickup = requirements.find((s) => s.id === to.loadStopId && s.type === 'PICKUP');
    return {
      id: existing?.id || `segment_${from.id}_${to.id}`,
      tripId: from.tripId,
      fromTripStopId: from.id,
      toTripStopId: to.id,
      plannedMiles:
        existing?.plannedMiles ?? String(estimateRouteMiles(from.location, to.location)),
      plannedMilesSource: existing?.plannedMilesSource || 'ROUTE_ESTIMATE',
      actualMiles: existing?.actualMiles,
      actualMilesSource: existing?.actualMilesSource,
      movementType: onboard.size ? 'LOADED' : 'EMPTY',
      tripSegmentLoad_tripSegment: [...onboard].map((loadId) => ({
        id: from.id + '-' + loadId,
        companyId: from.companyId,
        tripSegmentId: existing?.id || `segment_${from.id}_${to.id}`,
        loadId,
        createdAt: from.createdAt,
        updatedAt: from.updatedAt,
      })),
      positioningForLoadId: onboard.size ? undefined : pickup?.loadId,
    };
  });
}
export const segmentMiles = (s: TripSegment) => Number(s.actualMiles ?? s.plannedMiles);
export const activeLoadIds = (s: TripSegment) =>
  (s.tripSegmentLoad_tripSegment ?? []).map((link) => link.loadId);
export function calculateTripMiles(segments: TripSegment[]) {
  const physical = segments.filter((s) => s.movementType !== 'PERSONAL');
  const loadedMiles = physical
    .filter((s) => activeLoadIds(s).length > 0)
    .reduce((n, s) => n + segmentMiles(s), 0);
  const deadheadMiles = physical
    .filter((s) => activeLoadIds(s).length === 0)
    .reduce((n, s) => n + segmentMiles(s), 0);
  return { loadedMiles, deadheadMiles, totalMiles: loadedMiles + deadheadMiles };
}
export const calculateDeadheadMiles = (segments: TripSegment[]) =>
  calculateTripMiles(segments).deadheadMiles;
export function loadMileageWeights(
  loadIds: string[],
  segments: TripSegment[],
  includePositioning = true,
): number[] {
  return loadIds.map((id) =>
    segments.reduce((sum, segment) => {
      if (segment.movementType === 'PERSONAL') return sum;
      if (activeLoadIds(segment).includes(id))
        return sum + segmentMiles(segment) / activeLoadIds(segment).length;
      return (
        sum +
        (includePositioning && !activeLoadIds(segment).length && segment.positioningForLoadId === id
          ? segmentMiles(segment)
          : 0)
      );
    }, 0),
  );
}
