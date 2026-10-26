import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type { CreateTripInput } from '../trips/trips.models';
import type {
  CreateLoadInput,
  EstimateLoadInput,
  Load,
  LoadEstimate,
  LoadStatus,
  UpdateLoadInput,
} from './loads.models';

@Injectable({ providedIn: 'root' })
export class LoadsService extends FeatureService<Load> {
  constructor() {
    super('loads');
  }
  createLoad(input: CreateLoadInput) {
    return this.command<Load>('POST', 'loads', input);
  }
  saveLoad(input: UpdateLoadInput, id: string) {
    return this.command<Load>('PATCH', 'loads/' + id, input);
  }
  async updateLoad(id: string, status: LoadStatus) {
    if (['DELIVERED'].includes(status)) {
      const trip = this.loadTrip(id);
      if (!trip) throw Error('Dispatch this load before recording delivery.');
      return this.command('POST', `trips/${trip.id}/loads/${id}/deliver`, {});
    }
    return this.command('PATCH', 'loads/' + id, { status });
  }
  dispatchLoadToTrip(loadId: string, tripId: string) {
    return this.command('POST', `loads/${loadId}/dispatch`, { tripId });
  }
  reassignLoad(loadId: string, tripId: string) {
    return this.dispatchLoadToTrip(loadId, tripId);
  }
  createTripAndDispatchLoad(loadId: string, input: CreateTripInput) {
    return this.command('POST', `loads/${loadId}/dispatch`, {
      newTrip: input,
    });
  }
  removeLoadFromTrip(loadId: string, tripId = this.loadTrip(loadId)?.id) {
    if (!tripId) return Promise.resolve();
    return this.command('DELETE', `trips/${tripId}/loads/${loadId}`);
  }
  create(input: CreateLoadInput) {
    return this.createLoad(input);
  }
  update(id: string, input: UpdateLoadInput) {
    return this.saveLoad(input, id);
  }
  estimate(input: EstimateLoadInput) {
    return this.command<LoadEstimate>('POST', 'profitability/estimate', input);
  }
}
