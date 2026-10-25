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
  }
}
