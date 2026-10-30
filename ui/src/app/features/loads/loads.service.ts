import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { CreateTripInput } from '../trips/trips.models';
import { CreateLoadInput, Load, LoadStatus, UpdateLoadInput } from './loads.models';

@Injectable({ providedIn: 'root' })
export class LoadsService {
  private readonly api = inject(ApiClient);

  list(query: Record<string, unknown> = {}): Observable<Page<Load>> {
    return this.api.get<Page<Load>>('loads', query);
  }

  stats(
    query: Record<string, unknown> = {},
  ): Observable<{ active: number; delivered: number; revenue: number; rpm: number }> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<{ active: number; delivered: number; revenue: number; rpm: number }>(
      'loads/stats',
      filters,
    );
  }

  get(id: string): Observable<Load & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: Load; financials: Record<string, ApiRecord> }>('loads/' + id)
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }

  invoices(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('invoices', {
      ...query,
      loadId: id,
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
      loadId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }

  create(input: CreateLoadInput) {
    return this.api.post<Load>('loads', input);
  }

  save(input: UpdateLoadInput, id: string) {
    return this.api.patch<Load>('loads/' + id, input);
  }
  
  update(id: string, status: LoadStatus, tripId?: string) {
    if ([LoadStatus.DELIVERED].includes(status)) {
      if (!tripId) return throwError(() => Error('Dispatch this load before recording delivery.'));
      return this.api.post<Load>(`trips/${tripId}/loads/${id}/deliver`, {});
    }
    return this.api.patch<Load>('loads/' + id, { status });
  }

  dispatchToTrip(loadId: string, tripId: string) {
    return this.api.post<Load>(`loads/${loadId}/dispatch`, { tripId });
  }

  reassign(loadId: string, tripId: string) {
    return this.dispatchToTrip(loadId, tripId);
  }

  createTripAndDispatch(loadId: string, input: CreateTripInput) {
    return this.api.post<Load>(`loads/${loadId}/dispatch`, {
      newTrip: input,
    });
  }

  removeFromTrip(loadId: string, tripId: string) {
    return this.api.delete<Load>(`trips/${tripId}/loads/${loadId}`);
  }

  delete(id: string) {
    return this.api.delete<Load>('loads/' + id);
  }
}
