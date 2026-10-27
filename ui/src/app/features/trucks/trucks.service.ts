import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { CreateTruckInput, Truck, UpdateTruckInput } from './trucks.models';

@Injectable({ providedIn: 'root' })
export class TrucksService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<Truck>> {
    return this.api.get<Page<Truck>>('workspace/trucks', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('workspace/trucks/stats', filters);
  }
  get(id: string): Observable<Truck & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: Truck; financials: Record<string, ApiRecord> }>('workspace/trucks/' + id)
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }
  trips(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/trips', {
      ...query,
      truckId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  loads(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/loads', {
      ...query,
      truckId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  expenses(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/expenses', {
      ...query,
      truckId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  fuel(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/fuel', {
      ...query,
      truckId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  maintenance(
    id: string,
    page = 1,
    query: Record<string, unknown> = {},
  ): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/maintenance', {
      ...query,
      truckId: id,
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
      truckId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }

  create(input: CreateTruckInput) {
    return this.api.post<Truck>('trucks', input);
  }
  update(id: string, input: UpdateTruckInput) {
    return this.api.patch<Truck>('trucks/' + id, input);
  }
  addTruck(input: CreateTruckInput) {
    return this.create(input);
  }
  saveTruck(id: string, input: UpdateTruckInput) {
    return this.update(id, input);
  }
}
