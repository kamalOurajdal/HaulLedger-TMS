import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { CreateTripInput, Trip, TripStatus, UpdateTripInput } from './trips.models';

@Injectable({ providedIn: 'root' })
export class TripsService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<Trip>> {
    return this.api.get<Page<Trip>>('workspace/trips', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('workspace/trips/stats', filters);
  }
  get(id: string): Observable<Trip & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: Trip; financials: Record<string, ApiRecord> }>('workspace/trips/' + id)
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }
  loads(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/loads', {
      ...query,
      tripId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  expenses(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/expenses', {
      ...query,
      tripId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  fuel(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/fuel', {
      ...query,
      tripId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  documents(
    id: string,
    page = 1,
    query: Record<string, unknown> = {},
  ): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/documents', {
      ...query,
      tripId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }

  createTrip(input: CreateTripInput) {
    return this.api.post<Trip>('trips', input);
  }
  setTripStatus(id: string, status: TripStatus) {
    return this.api.patch<Trip>('trips/' + id, { status });
  }
  reorderTripStops(id: string, stopIds: string[]) {
    return this.api.patch<Trip>(`trips/${id}/stops/reorder`, { stopIds });
  }
  setSegmentMiles(tripId: string, id: string, miles: string, actual = false) {
    return this.api.patch<Trip>(`trips/${tripId}/segments/${id}`, {
      [actual ? 'actualMiles' : 'plannedMiles']: miles,
      [actual ? 'actualMilesSource' : 'plannedMilesSource']: 'MANUAL',
    });
  }
  create(input: CreateTripInput) {
    return this.createTrip(input);
  }
  update(id: string, input: UpdateTripInput) {
    return this.api.patch<Trip>('trips/' + id, input);
  }
}
