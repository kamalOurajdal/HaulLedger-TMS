import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { DocumentRecord } from '../documents/documents.models';
import { Invoice } from '../invoices/invoices.models';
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

  get(id: string): Observable<Load> {
    return this.api.get<{ data: Load }>('loads/' + id).pipe(map((response) => response.data));
  }

  invoices(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<Invoice>> {
    return this.api.get<Page<Invoice>>('invoices', {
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
  ): Observable<Page<DocumentRecord>> {
    return this.api.get<Page<DocumentRecord>>('documents', {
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

  cancel(id: string) {
    return this.api.post<Load>(`loads/${id}/cancel`, {});
  }
}
