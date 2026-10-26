import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type {
  CreateInvoiceInput,
  Invoice,
  InvoiceStatus,
  UpdateInvoiceInput,
} from './invoices.models';

@Injectable({ providedIn: 'root' })
export class InvoicesService extends FeatureService<Invoice> {
  constructor() {
    super('invoices');
  }
  create(input: CreateInvoiceInput) {
    return this.command<Invoice>('POST', 'invoices', input);
  }
  update(id: string, input: UpdateInvoiceInput) {
    return this.command<Invoice>('PATCH', 'invoices/' + id, input);
  }
  setInvoiceDates(id: string, invoiceDate: string, dueDate: string) {
    return this.update(id, { invoiceDate, dueDate });
  }
  setInvoiceStatus(id: string, status: InvoiceStatus) {
    if (!['SENT', 'VOID'].includes(status))
      throw Error('Invoice payment status is calculated from recorded payments.');
    return this.command('POST', 'invoices/' + id + (status === 'VOID' ? '/void' : '/send'), {});
  }
  refreshInvoices() {
    return this.refresh();
  }
}
