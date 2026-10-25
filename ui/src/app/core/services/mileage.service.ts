import { Injectable, inject } from '@angular/core';
import { WorkspaceState } from './workspace-state';
import {
  buildTripSegments,
  calculateTripMiles,
  locationLabel,
  segmentMiles,
} from '../../domain/utils/route';
@Injectable({ providedIn: 'root' })
export class MileageService {
  private data = inject(WorkspaceState);
  tripMiles(id: string) {
    return calculateTripMiles(this.data.tripSegments().filter((s) => s.tripId === id));
  }
  segmentRows(id: string) {
    const stops = this.data
      .tripStops()
      .filter((s) => s.tripId === id)
      .sort((a, b) => a.plannedSequence - b.plannedSequence);
    return this.data
      .tripSegments()
      .filter((s) => s.tripId === id)
      .map((s) => ({
        ...s,
        sequence: stops.find((t) => t.id === s.fromTripStopId)?.plannedSequence || 0,
        originLabel: locationLabel(stops.find((t) => t.id === s.fromTripStopId)?.location),
        destinationLabel: locationLabel(stops.find((t) => t.id === s.toTripStopId)?.location),
        miles: segmentMiles(s),
        source:
          s.actualMiles !== undefined
            ? 'Actual · ' + s.actualMilesSource
            : 'Planned · ' + (s.plannedMilesSource === 'MANUAL' ? 'Manual' : 'Mock route estimate'),
      }))
      .sort((a, b) => a.sequence - b.sequence);
  }
  rebuild(id: string) {
    const segments = buildTripSegments(
      this.data.tripStops().filter((s) => s.tripId === id),
      this.data.loadStops(),
      this.data.tripSegments().filter((s) => s.tripId === id),
    );
    this.data.tripSegments.update((rows) => [...rows.filter((s) => s.tripId !== id), ...segments]);
    this.syncJurisdictions(id);
  }
  updateMiles(id: string, miles: number, actual = false) {
    if (!Number.isFinite(miles) || miles < 0) throw Error('Miles must be zero or greater.');
    const segment = this.data.tripSegments().find((s) => s.id === id);
    if (!segment) throw Error('Segment not found.');
    this.data.tripSegments.update((rows) =>
      rows.map((s) =>
        s.id === id
          ? {
              ...s,
              ...(actual
                ? { actualMiles: miles, actualMilesSource: 'MANUAL' as const }
                : { plannedMiles: miles, plannedMilesSource: 'MANUAL' as const }),
            }
          : s,
      ),
    );
    this.syncJurisdictions(segment.tripId);
  }
  syncJurisdictions(id: string) {
    const trip = this.data.trips().find((t) => t.id === id);
    if (!trip?.startDate) return;
    const quarter = this.data
      .iftaQuarters()
      .find(
        (q) =>
          q.year === Number(trip.startDate!.slice(0, 4)) &&
          q.quarter === Math.ceil(Number(trip.startDate!.slice(5, 7)) / 3),
      );
    if (!quarter) return;
    const totals = new Map<string, number>();
    for (const segment of this.data
      .tripSegments()
      .filter((s) => s.tripId === id && s.movementType !== 'PERSONAL')) {
      const from = this.data.tripStops().find((s) => s.id === segment.fromTripStopId)
        ?.location.state;
      const to = this.data.tripStops().find((s) => s.id === segment.toTripStopId)?.location.state;
      // Mock jurisdiction split only. Actual state mileage can be entered independently and is preserved.
      const states = [...new Set([from, to].filter((s): s is string => !!s))];
      states.forEach((state) =>
        totals.set(state, (totals.get(state) || 0) + segmentMiles(segment) / states.length),
      );
    }
    const protectedStates = this.data
      .jurisdictionMiles()
      .filter((m) => m.tripId === id && m.source !== 'Route Estimate')
      .map((m) => m.jurisdiction);
    this.data.jurisdictionMiles.update((rows) => [
      ...rows.filter((m) => m.tripId !== id || m.source !== 'Route Estimate'),
      ...[...totals]
        .filter(([state]) => !protectedStates.includes(state))
        .map(([jurisdiction, miles]) => ({
          id: `JM-${id}-${jurisdiction}`,
          tripId: id,
          truckId: trip.truckId,
          quarterId: quarter.id,
          jurisdiction,
          miles,
          source: 'Route Estimate' as const,
        })),
    ]);
  }
}
