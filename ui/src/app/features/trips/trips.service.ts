import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import {
  CreateTripInput,
  Trip,
  StartTripInput,
  CompleteTripInput,
  UpdateTripInput,
} from './trips.models';

@Injectable({ providedIn: 'root' })
export class TripsService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<Trip>> {
    return this.api.get<Page<Trip>>('trips', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('trips/stats', filters);
  }
  get(id: string): Observable<Trip & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: Trip; financials: Record<string, ApiRecord> }>('trips/' + id)
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }
  loads(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('loads', {
      ...query,
      tripId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  expenses(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('expenses', {
      ...query,
      tripId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  fuel(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('fuel', {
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
    return this.api.get<Page<ApiRecord>>('documents', {
      ...query,
      tripId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }

  createTrip(input: CreateTripInput) {
    return this.api.post<Trip>('trips', input);
  }
  setTripStatus(id: string, status: NonNullable<UpdateTripInput['status']>) {
    return this.api.patch<Trip>('trips/' + id, { status });
  }
  startTrip(id: string, input: StartTripInput) {
    return this.api.post<Trip>(`trips/${id}/start`, input);
  }
  completeTrip(id: string, input: CompleteTripInput) {
    return this.api.post<Trip>(`trips/${id}/complete`, input);
  }
  create(input: CreateTripInput) {
    return this.createTrip(input);
  }
  update(id: string, input: UpdateTripInput) {
    return this.api.patch<Trip>('trips/' + id, input);
  }
}
