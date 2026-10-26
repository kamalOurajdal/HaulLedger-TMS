import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Column, DataTable } from '../../../shared/components/data-table';
import { SHARED } from '../../../shared/components/ui';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { PaymentsService } from '../../payments/payments.service';
import { InvoicesService } from '../invoices.service';

import { toSignal } from '@angular/core/rxjs-interop';
import { ActionsService } from '../../../core/services/actions.service';
import { documentColumns } from '../../../shared/components/domain-columns';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { InvoiceStatus } from '../invoices.models';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: InvoicesService }],
  selector: 'app-invoice-detail',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    ...SHARED,
    DataTable,
    RelationshipStrip,
  ],
  templateUrl: './invoice-detail.html',
})
export class InvoiceDetail {
  private paymentsService = inject(PaymentsService);
  data = inject(InvoicesService);
  a = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  id = computed(() => this.params()?.get('id') || '');
  invoice = this.data.detail;
  lines = computed(() => this.data.invoiceLines().filter((l) => l.invoiceId === this.id()));
  payments = computed(() =>
    this.data
      .payments()
      .filter((p) => this.data.paymentInvoices(p.id).some((a) => a.invoiceId === this.id())),
  );
  documents = computed(() =>
    this.data
      .documents()
      .filter((d) => this.lines().some((l) => l.loadId && l.loadId === d.loadId)),
  );
  documentColumns = documentColumns;
  lineColumns: Column[] = [
    { field: 'loadId', idField: 'loadId', label: 'Load', type: 'link', route: '/loads' },
    { field: 'description', label: 'Description' },
    { field: 'quantity', label: 'Quantity', type: 'number' },
    { field: 'rate', label: 'Rate', type: 'money' },
    { field: 'amount', label: 'Amount', type: 'money' },
  ];
  paymentColumns: Column[] = [
    { field: 'paymentDate', label: 'Date', type: 'date' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'method', label: 'Method' },
    { field: 'referenceNumber', label: 'Reference' },
    { field: 'deletedAt', label: 'Reversed', type: 'date' },
  ];
  voidInvoice() {
    this.a.confirm(
      'Void this invoice? Its loads will become available for invoicing again.',
      async () => {
        await this.data.setInvoiceStatus(this.id(), InvoiceStatus.VOID);
        this.a.notify('Invoice voided.');
      },
    );
  }
  async send() {
    await this.a.run(async () => {
      await this.data.setInvoiceStatus(this.id(), InvoiceStatus.SENT);
      this.a.notify('Invoice marked as sent. No message was sent.');
    });
  }
  markPaid() {
    this.a.confirm('Record the remaining balance as a payment?', async () => {
      if (
        await this.paymentsService.recordPayment(this.id(), {
          amount: this.data.balance(this.id()).toFixed(2),
          method: 'OTHER',
          referenceNumber: 'Manual balance payment',
          paymentDate: new Date().toISOString(),
        })
      )
        this.a.notify('Invoice paid in full.');
    });
  }
}
