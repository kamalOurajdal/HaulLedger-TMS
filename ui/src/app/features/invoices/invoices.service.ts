import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { CreateInvoiceInput, Invoice, InvoiceStatus, UpdateInvoiceInput } from './invoices.models';

@Injectable({ providedIn: 'root' })
export class InvoicesService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<Invoice>> {
    return this.api.get<Page<Invoice>>('workspace/invoices', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('workspace/invoices/stats', filters);
  }
  get(id: string): Observable<Invoice & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: Invoice; financials: Record<string, ApiRecord> }>('workspace/invoices/' + id)
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }
  payments(id: string, page = 1, query: Record<string, unknown> = {}): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/payments', {
      ...query,
      invoiceId: id,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }
  documents(
    loadId: string,
    page = 1,
    query: Record<string, unknown> = {},
  ): Observable<Page<ApiRecord>> {
    return this.api.get<Page<ApiRecord>>('workspace/documents', {
      ...query,
      loadId,
      page,
      pageSize: query['pageSize'] ?? 10,
    });
  }

  create(input: CreateInvoiceInput) {
    return this.api.post<Invoice>('invoices', input);
  }
  update(id: string, input: UpdateInvoiceInput) {
    return this.api.patch<Invoice>('invoices/' + id, input);
  }
  setInvoiceDates(id: string, invoiceDate: string, dueDate: string) {
    return this.update(id, { invoiceDate, dueDate });
  }
  setInvoiceStatus(id: string, status: InvoiceStatus) {
    if (!['SENT', 'VOID'].includes(status))
      throw Error('Invoice payment status is calculated from recorded payments.');
    return this.api.post<Invoice>('invoices/' + id + (status === 'VOID' ? '/void' : '/send'), {});
  }
}
