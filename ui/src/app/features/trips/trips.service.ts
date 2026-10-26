import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type { CreateTripInput, Trip, TripStatus, UpdateTripInput } from './trips.models';

@Injectable({ providedIn: 'root' })
export class TripsService extends FeatureService<Trip> {
  constructor() {
    super('trips');
  }
  async createTrip(input: CreateTripInput) {
    return this.command<Trip>('POST', 'trips', input);
  }
  setTripStatus(id: string, status: TripStatus) {
    return this.command('PATCH', 'trips/' + id, { status });
  }
  reorderTripStops(id: string, stopIds: string[]) {
    return this.command('PATCH', `trips/${id}/stops/reorder`, { stopIds });
  }
  setSegmentMiles(id: string, miles: string, actual = false) {
    const segment = this.tripSegments().find((s) => s.id === id);
    if (!segment) throw Error('Reload the trip before updating its mileage.');
    return this.command('PATCH', `trips/${segment.tripId}/segments/${id}`, {
      [actual ? 'actualMiles' : 'plannedMiles']: miles,
      [actual ? 'actualMilesSource' : 'plannedMilesSource']: 'MANUAL',
    });
  }
  create(input: CreateTripInput) {
    return this.createTrip(input);
  }
  async update(id: string, input: UpdateTripInput) {
    return this.command<Trip>('PATCH', 'trips/' + id, input);
  }
}
