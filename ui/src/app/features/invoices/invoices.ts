import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { DataTable } from '../../shared/components/data-table';
import { SHARED } from '../../shared/components/ui';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { InvoicesService } from './invoices.service';

import { INVOICE_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { invoiceColumns } from '../../shared/components/domain-columns';
import { invoiceRow } from '../../shared/utils/view-rows';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: InvoicesService }],
  selector: 'app-invoices',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './invoices.html',
})
export class Invoices {
  private remoteFilters = bindRemoteFilters(() => ({
    search: this.query(),
    status: this.status(),
  }));
  data = inject(InvoicesService);
  a = inject(ActionsService);
  query = signal('');
  status = signal('');
  statuses = [...INVOICE_STATUSES];
  rows = computed(() => this.data.invoices().map((i) => invoiceRow(this.data, i)));
  columns = invoiceColumns;
  outstanding = computed(() =>
    this.data
      .invoices()
      .filter((i) => i.status !== 'DRAFT')
      .reduce((s, i) => s + this.data.balance(i.id), 0),
  );
  due = computed(() =>
    this.data
      .invoices()
      .filter((i) => i.status === 'DUE_SOON')
      .reduce((s, i) => s + this.data.balance(i.id), 0),
  );
  overdue = computed(() =>
    this.data
      .invoices()
      .filter((i) => i.status === 'OVERDUE')
      .reduce((s, i) => s + this.data.balance(i.id), 0),
  );
  paid = computed(() =>
    this.data
      .payments()
      .filter((p) => !p.deletedAt && p.paymentDate.startsWith(new Date().toISOString().slice(0, 7)))
      .reduce((s, p) => s + Number(p.amount), 0),
  );
}
