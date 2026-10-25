import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { ButtonModule } from 'primeng/button';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Component, inject, computed, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SHARED } from '../../shared/components/ui';
import { DataTable, Column } from '../../shared/components/data-table';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
import { RelationshipStrip } from '../../shared/components/relationship-strip';
import {
  expenseColumns,
  fuelColumns,
  invoiceColumns,
  documentColumns,
} from '../../shared/components/domain-columns';
import { fuelRow, invoiceRow } from '../../shared/utils/view-rows';
import { INVOICE_STATUSES } from '../../core/config/domain-options';
@Component({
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
  data = inject(WorkspaceService);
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
      .filter(
        (p) =>
          p.status === 'COMPLETED' &&
          p.paymentDate.startsWith(new Date().toISOString().slice(0, 7)),
      )
      .reduce((s, p) => s + p.amount, 0),
  );
}
