import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import {
  CreatePaymentInput,
  InvoicePaymentInput,
  Payment,
  UpdatePaymentInput,
} from './payments.models';

@Injectable({ providedIn: 'root' })
export class PaymentsService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<Payment>> {
    return this.api.get<Page<Payment>>('workspace/payments', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('workspace/payments/stats', filters);
  }
  get(id: string): Observable<Payment & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: Payment; financials: Record<string, ApiRecord> }>('workspace/payments/' + id)
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }

  create(input: CreatePaymentInput) {
    return this.api.post<Payment>('payments', input);
  }
  update(id: string, input: UpdatePaymentInput) {
    return this.api.patch<Payment>('payments/' + id, input);
  }
  recordPayment(invoiceId: string, input: InvoicePaymentInput) {
    return this.api.post<Payment>('invoices/' + invoiceId + '/payments', input);
  }
}
