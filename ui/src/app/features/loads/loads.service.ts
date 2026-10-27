import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { CreateTripInput } from '../trips/trips.models';
import {
  CreateLoadInput,
  EstimateLoadInput,
  Load,
  LoadEstimate,
  LoadStatus,
  UpdateLoadInput,
} from './loads.models';

@Injectable({ providedIn: 'root' })
export class LoadsService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<Load>> {
    return this.api.get<Page<Load>>('workspace/loads', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<{ active: number, delivered: number, revenue: number, rpm: number }> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<{ active: number, delivered: number, revenue: number, rpm: number }>('workspace/loads/stats', filters);
  }
  get(id: string): Observable<Load & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: Load; financials: Record<string, ApiRecord> }>('workspace/loads/' + id)
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }
  expenses(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/expenses', {
      ...query,
      loadId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  invoices(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/invoices', {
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
    return this.api.get<Page<ApiRecord>>('workspace/documents', {
      ...query,
      loadId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }

  createLoad(input: CreateLoadInput) {
    return this.api.post<Load>('loads', input);
  }
  saveLoad(input: UpdateLoadInput, id: string) {
    return this.api.patch<Load>('loads/' + id, input);
  }
  updateLoad(id: string, status: LoadStatus, tripId?: string) {
    if ([LoadStatus.DELIVERED].includes(status)) {
      if (!tripId) return throwError(() => Error('Dispatch this load before recording delivery.'));
      return this.api.post<Load>(`trips/${tripId}/loads/${id}/deliver`, {});
    }
    return this.api.patch<Load>('loads/' + id, { status });
  }
  dispatchLoadToTrip(loadId: string, tripId: string) {
    return this.api.post<Load>(`loads/${loadId}/dispatch`, { tripId });
  }
  reassignLoad(loadId: string, tripId: string) {
    return this.dispatchLoadToTrip(loadId, tripId);
  }
  createTripAndDispatchLoad(loadId: string, input: CreateTripInput) {
    return this.api.post<Load>(`loads/${loadId}/dispatch`, {
      newTrip: input,
    });
  }
  removeLoadFromTrip(loadId: string, tripId: string) {
    return this.api.delete<Load>(`trips/${tripId}/loads/${loadId}`);
  }
  create(input: CreateLoadInput) {
    return this.createLoad(input);
  }
  update(id: string, input: UpdateLoadInput) {
    return this.saveLoad(input, id);
  }
  estimate(input: EstimateLoadInput) {
    return this.api.post<LoadEstimate>('profitability/estimate', input);
  }
}
