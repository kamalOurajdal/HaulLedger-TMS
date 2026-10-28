import { LoadStopType } from '../../modules/loads/loads.enums.js';
import { MovementType } from '../../modules/trips/trips.enums.js';

import { invariant } from './domain-error.js';
import { decimal, sum, type DecimalValue } from './money.js';
export interface CommercialStop {
  id: string;
  loadId: string;
  sequence: number;
  type: LoadStopType;
}
export interface PhysicalStop {
  id: string;
  loadStopId: string | null;
}
export interface SegmentMileage {
  plannedMiles: DecimalValue;
  actualMiles: DecimalValue | null;
  movementType: MovementType;
  loadIds: string[];
  positioningForLoadId?: string | null;
}
export function validateCommercialStops(
  stops: {
    type: LoadStopType;
    appointmentStart?: Date | null;
    appointmentEnd?: Date | null;
  }[],
) {
  invariant(
    stops.some((s) => s.type === LoadStopType.PICKUP) &&
      stops.some((s) => s.type === LoadStopType.DELIVERY),
    'INVALID_STOP_SEQUENCE',
    'A load requires at least one pickup and one delivery.',
    422,
  );
  invariant(
    stops[0]?.type !== LoadStopType.DELIVERY &&
      stops.at(-1)?.type !== LoadStopType.PICKUP,
    'INVALID_STOP_SEQUENCE',
    'Pickup must precede delivery.',
    422,
  );
  for (const stop of stops)
    invariant(
      !stop.appointmentStart ||
        !stop.appointmentEnd ||
        stop.appointmentStart <= stop.appointmentEnd,
      'VALIDATION_ERROR',
      'Appointment end must follow its start.',
      422,
    );
}
export function validateStopSequence(
  physical: PhysicalStop[],
  requirements: CommercialStop[],
) {
  const indices = new Map<string, number>();
  physical.forEach((stop, index) => {
    if (stop.loadStopId) {
      invariant(
        !indices.has(stop.loadStopId),
        'INVALID_STOP_SEQUENCE',
        'A load stop cannot occur twice.',
        422,
      );
      indices.set(stop.loadStopId, index);
    }
  });
  invariant(
    indices.size === requirements.length,
    'INVALID_STOP_SEQUENCE',
    'The route must include every assigned load stop exactly once.',
    422,
  );
  for (const loadId of new Set(requirements.map((s) => s.loadId))) {
    let previous = -1;
    for (const stop of requirements
      .filter((s) => s.loadId === loadId)
      .sort((a, b) => a.sequence - b.sequence)) {
      const index = indices.get(stop.id);
      invariant(
        index !== undefined && index > previous,
        'INVALID_STOP_SEQUENCE',
        `Load ${loadId} must visit its pickups and deliveries in commercial stop order.`,
        422,
      );
      previous = index;
    }
  }
}
export function buildSegments(
  physical: PhysicalStop[],
  requirements: CommercialStop[],
) {
  validateStopSequence(physical, requirements);
  const onboard = new Set<string>();
  const result: {
    fromTripStopId: string;
    toTripStopId: string;
    loadIds: string[];
    movementType: MovementType;
    positioningForLoadId?: string;
  }[] = [];
  for (let i = 0; i < physical.length - 1; i++) {
    const from = physical[i]!;
    const commercial = requirements.find((s) => s.id === from.loadStopId);
    if (commercial?.type === LoadStopType.PICKUP)
      onboard.add(commercial.loadId);
    if (commercial?.type === LoadStopType.DELIVERY) {
      const next = requirements
        .filter(
          (s) =>
            s.loadId === commercial.loadId && s.sequence > commercial.sequence,
        )
        .sort((a, b) => a.sequence - b.sequence)
        .find((s) => s.type !== LoadStopType.STOP);
      if (!next || next.type === LoadStopType.PICKUP)
        onboard.delete(commercial.loadId);
    }
    const nextPickup = physical
      .slice(i + 1)
      .map((p) => requirements.find((s) => s.id === p.loadStopId))
      .find((s) => s?.type === LoadStopType.PICKUP);
    result.push({
      fromTripStopId: from.id,
      toTripStopId: physical[i + 1]!.id,
      loadIds: [...onboard],
      movementType: onboard.size ? MovementType.LOADED : MovementType.EMPTY,
      positioningForLoadId: onboard.size ? undefined : nextPickup?.loadId,
    });
  }
  return result;
}
export function tripMiles(segments: SegmentMileage[]) {
  const included = segments.filter(
    (s) => s.movementType !== MovementType.PERSONAL,
  );
  const miles = (s: SegmentMileage) => decimal(s.actualMiles ?? s.plannedMiles);
  return {
    totalMiles: sum(included.map(miles)),
    loadedMiles: sum(included.filter((s) => s.loadIds.length > 0).map(miles)),
    deadheadMiles: sum(included.filter((s) => !s.loadIds.length).map(miles)),
  };
}
export function loadMiles(
  loadId: string,
  segments: SegmentMileage[],
  includePositioning = true,
) {
  return sum(
    segments
      .filter((s) => s.movementType !== MovementType.PERSONAL)
      .map((s) => {
        const miles = decimal(s.actualMiles ?? s.plannedMiles);
        if (s.loadIds.includes(loadId)) return miles.div(s.loadIds.length);
        return includePositioning &&
          !s.loadIds.length &&
          s.positioningForLoadId === loadId
          ? miles
          : decimal(0);
      }),
  );
}
