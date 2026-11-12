import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { CreateCustomerInput, Customer, UpdateCustomerInput } from './customers.models';

@Injectable({ providedIn: 'root' })
export class CustomersService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<Customer>> {
    return this.api.get<Page<Customer>>('customers', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('customers/stats', filters);
  }
  get(id: string): Observable<Customer> {
    return this.api
      .get<{ data: Customer }>('customers/' + id)
      .pipe(map((response) => response.data));
  }
  loads(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('loads', {
      ...query,
      customerId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  invoices(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('invoices', {
      ...query,
      customerId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  payments(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('payments', {
      ...query,
      customerId: id,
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
      customerId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }

  create(input: CreateCustomerInput) {
    return this.api.post<Customer>('customers', input);
  }
  update(id: string, input: UpdateCustomerInput) {
    return this.api.patch<Customer>('customers/' + id, input);
  }
  addCustomer(input: CreateCustomerInput) {
    return this.create(input);
  }
  saveCustomerNotes(id: string, notes: string) {
    return this.update(id, { notes });
  }

  delete(id: string) {
    return this.api.delete<Customer>(`customers/${id}`);
  }

  deactivate(id: string) {
    return this.api.post<Customer>(`customers/${id}/deactivate`, {});
  }

  activate(id: string) {
    return this.api.post<Customer>(`customers/${id}/activate`, {});
  }
}
