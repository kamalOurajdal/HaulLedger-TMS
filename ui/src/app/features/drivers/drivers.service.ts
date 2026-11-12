import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { PerDiemPage } from '../per-diems/per-diems.service';
import { CreateDriverInput, Driver, UpdateDriverInput } from './drivers.models';

@Injectable({ providedIn: 'root' })
export class DriversService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<Driver>> {
    return this.api.get<Page<Driver>>('drivers', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('drivers/stats', filters);
  }
  get(id: string): Observable<Driver> {
    return this.api.get<{ data: Driver }>('drivers/' + id).pipe(map((response) => response.data));
  }
  trips(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('trips', {
      ...query,
      driverId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  loads(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('loads', {
      ...query,
      driverId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  settlements(
    id: string,
    page = 1,
    query: Record<string, unknown> = {},
  ): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('settlements', {
      ...query,
      driverId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  expenses(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('expenses', {
      ...query,
      driverId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  perDiems(id: string, page = 1, query: Record<string, unknown> = {}): Observable<PerDiemPage> {
    return this.api.get<PerDiemPage>('per-diems', {
      ...query,
      driverId: id,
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
      driverId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }

  create(input: CreateDriverInput) {
    return this.api.post<Driver>('drivers', input);
  }
  update(id: string, input: UpdateDriverInput) {
    return this.api.patch<Driver>('drivers/' + id, input);
  }
  createDriver(input: CreateDriverInput) {
    return this.create(input);
  }
  updateDriver(id: string, input: UpdateDriverInput) {
    return this.update(id, input);
  }

  deactivate(id: string) {
    return this.api.post<Driver>(`drivers/${id}/deactivate`, {});
  }

  activate(id: string) {
    return this.api.post<Driver>(`drivers/${id}/activate`, {});
  }

  delete(id: string) {
    return this.api.delete<Driver>(`drivers/${id}`);
  }
}
