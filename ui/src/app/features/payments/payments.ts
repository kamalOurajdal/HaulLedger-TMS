import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { InputTextModule } from 'primeng/inputtext';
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
@Component({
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
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  query = signal('');
  rows = computed(() =>
    this.data.payments().map((p) => ({
      ...p,
      invoice: p.invoice || this.data.invoiceLabel(p.invoiceId),
      customer: this.data.label(
        this.data.invoices().find((i) => i.id === p.invoiceId)?.customerId,
        'customer',
      ),
    })),
  );
  total = computed(() =>
    this.rows()
      .filter((p) => p.status === 'COMPLETED')
      .reduce((s, p) => s + p.amount, 0),
  );
  fees = computed(() =>
    this.rows()
      .filter((p) => p.status === 'COMPLETED')
      .reduce((s, p) => s + p.factoringFee, 0),
  );
  columns: Column[] = [
    { field: 'invoice', idField: 'invoiceId', label: 'Invoice', type: 'link', route: '/invoices' },
    { field: 'customer', label: 'Customer' },
    { field: 'paymentDate', label: 'Date', type: 'date' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'paymentMethod', label: 'Method' },
    { field: 'factoringFee', label: 'Factoring fee', type: 'money' },
    { field: 'referenceNumber', label: 'Reference' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
}
