import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { Column, DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { recordLabel } from '../../shared/utils/record-label';
import { Payment } from './payments.models';
import { PaymentsService } from './payments.service';
import { AppRessource } from '../../core/config/domain-options';

@Component({
  selector: 'app-payments',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './payments.html',
})
export class Payments extends ResourcePageBase<
  Payment,
  ObservableValue<ReturnType<PaymentsService['stats']>>
> {
  constructor() {
    super(AppRessource.PAYMENTS, inject(PaymentsService));
  }

  readonly recordLabel = recordLabel;
  readPaymentInvoices(paymentId: string) {
    return this.rows().find((p) => p.id === paymentId)?.paymentAllocation_payment ?? [];
  }
  readonly displayRows = computed(() =>
    this.rows().map((p) => ({
      ...p,
      customer: this.recordLabel(p.customer),
      invoices: this.readPaymentInvoices(p.id)
        .map((a) => this.recordLabel(a.invoice))
        .join(', '),
      status: p.reversedAt ? 'REVERSED' : 'COMPLETED',
    })),
  );

  override readonly columns: Column[] = [
    { field: 'invoices', label: 'Invoices' },
    { field: 'customer', label: 'Customer' },
    { field: 'paymentDate', label: 'Date', type: 'date' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'method', label: 'Method' },
    { field: 'referenceNumber', label: 'Reference' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
}
