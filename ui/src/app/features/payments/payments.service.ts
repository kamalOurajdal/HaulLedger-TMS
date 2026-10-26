import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type {
  CreatePaymentInput,
  InvoicePaymentInput,
  Payment,
  UpdatePaymentInput,
} from './payments.models';

@Injectable({ providedIn: 'root' })
export class PaymentsService extends FeatureService<Payment> {
  constructor() {
    super('payments');
  }
  create(input: CreatePaymentInput) {
    return this.command<Payment>('POST', 'payments', input);
  }
  update(id: string, input: UpdatePaymentInput) {
    return this.command<Payment>('PATCH', 'payments/' + id, input);
  }
  recordPayment(invoiceId: string, input: InvoicePaymentInput) {
    return this.command<Payment>('POST', 'invoices/' + invoiceId + '/payments', input);
  }
}
