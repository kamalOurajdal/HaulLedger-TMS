import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { CreateVendorInput, UpdateVendorInput, Vendor } from './vendors.models';

@Injectable({ providedIn: 'root' })
export class VendorsService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<Vendor>> {
    return this.api.get<Page<Vendor>>('workspace/vendors', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('workspace/vendors/stats', filters);
  }
  get(id: string): Observable<Vendor & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: Vendor; financials: Record<string, ApiRecord> }>('workspace/vendors/' + id)
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }
  expenses(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/expenses', {
      ...query,
      vendorId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  fuel(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/fuel', {
      ...query,
      vendorId: id,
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
      vendorId: id,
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
      vendorId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }

  create(input: CreateVendorInput) {
    return this.api.post<Vendor>('vendors', input);
  }
  update(id: string, input: UpdateVendorInput) {
    return this.api.patch<Vendor>('vendors/' + id, input);
  }
  addVendor(input: CreateVendorInput) {
    return this.create(input);
  }
  saveVendorNotes(id: string, notes: string) {
    return this.update(id, { notes });
  }
}
