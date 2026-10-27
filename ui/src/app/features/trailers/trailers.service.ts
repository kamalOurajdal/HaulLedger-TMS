import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { CreateTrailerInput, Trailer, UpdateTrailerInput } from './trailers.models';

@Injectable({ providedIn: 'root' })
export class TrailersService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<Trailer>> {
    return this.api.get<Page<Trailer>>('workspace/trailers', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('workspace/trailers/stats', filters);
  }
  get(id: string): Observable<Trailer & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: Trailer; financials: Record<string, ApiRecord> }>('workspace/trailers/' + id)
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }
  trips(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/trips', {
      ...query,
      trailerId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  loads(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/loads', {
      ...query,
      trailerId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  expenses(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/expenses', {
      ...query,
      trailerId: id,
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
      trailerId: id,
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
      trailerId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }

  create(input: CreateTrailerInput) {
    return this.api.post<Trailer>('trailers', input);
  }
  update(id: string, input: UpdateTrailerInput) {
    return this.api.patch<Trailer>('trailers/' + id, input);
  }
  addTrailer(input: CreateTrailerInput) {
    return this.create(input);
  }
  saveTrailer(id: string, input: UpdateTrailerInput) {
    return this.update(id, input);
  }
}
