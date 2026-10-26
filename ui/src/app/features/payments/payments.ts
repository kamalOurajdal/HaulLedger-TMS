import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { Column, DataTable } from '../../shared/components/data-table';
import { SHARED } from '../../shared/components/ui';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { PaymentsService } from './payments.service';

import { ActionsService } from '../../core/services/actions.service';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: PaymentsService }],
  selector: 'app-payments',
  imports: [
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
export class Payments {
  private remoteFilters = bindRemoteFilters(() => ({ search: this.query() }));
  data = inject(PaymentsService);
  a = inject(ActionsService);
  query = signal('');
  rows = computed(() =>
    this.data.payments().map((p) => ({
      ...p,
      customer: this.data.label(p.customerId, 'customer'),
      invoices: this.data
        .paymentInvoices(p.id)
        .map((a) => this.data.invoiceLabel(a.invoiceId))
        .join(', '),
      status: p.deletedAt ? 'REVERSED' : 'COMPLETED',
    })),
  );
  total = computed(() =>
    this.data
      .payments()
      .filter((p) => !p.deletedAt)
      .reduce((sum, p) => sum + Number(p.amount), 0),
  );
  columns: Column[] = [
    { field: 'invoices', label: 'Invoices', filter: false },
    { field: 'customer', label: 'Customer' },
    { field: 'paymentDate', label: 'Date', type: 'date' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'method', label: 'Method' },
    { field: 'referenceNumber', label: 'Reference' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
}
