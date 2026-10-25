import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { ButtonModule } from 'primeng/button';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Component, inject, computed, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { SHARED } from '../../shared/components/ui';
import { DataTable, Column } from '../../shared/components/data-table';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
import { ENTITY_STATUSES } from '../../core/config/domain-options';
@Component({
  selector: 'app-entity-directory',
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './entity-directory.html',
})
export class EntityDirectory {
  private remoteFilters = bindRemoteFilters(() => ({
    search: this.query(),
    status: this.status()?.toUpperCase().replaceAll(' ', '_'),
  }));
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  kind = inject(ActivatedRoute).snapshot.data['kind'] as 'customers' | 'vendors';
  query = signal('');
  status = signal('');
  title = this.kind.charAt(0).toUpperCase() + this.kind.slice(1);
  action = this.kind === 'customers' ? 'Add Customer' : 'Add Vendor';
  subtitle =
    this.kind === 'customers'
      ? 'The relationships that turn your miles into revenue.'
      : 'The people and businesses that keep your fleet moving.';
  all = computed(() =>
    this.kind === 'customers'
      ? this.data
          .customers()
          .map((c) => ({ ...c, ...this.data.repository.financials()['customer:' + c.id] }))
      : this.data
          .vendors()
          .map((v) => ({ ...v, ...this.data.repository.financials()['vendor:' + v.id] })),
  );
  rows = computed(() => this.all());
  paymentDays(customerId: string) {
    const invoices = this.data.invoices().filter((i) => i.customerId === customerId);
    const payments = this.data
      .payments()
      .filter((p) => p.status === 'COMPLETED' && invoices.some((i) => i.id === p.invoiceId));
    return payments.length
      ? payments.reduce(
          (sum, p) =>
            sum +
            (Date.parse(p.paymentDate) -
              Date.parse(invoices.find((i) => i.id === p.invoiceId)!.invoiceDate)) /
              86400000,
          0,
        ) / payments.length
      : 0;
  }
  statuses() {
    return [...ENTITY_STATUSES];
  }
  columns: Column[] =
    this.kind === 'customers'
      ? [
          { field: 'name', label: 'Customer', type: 'link', route: '/customers', idField: 'id' },
          { field: 'type', label: 'Type', type: 'status' },
          { field: 'mcNumber', label: 'MC #' },
          { field: 'loads', label: 'Loads', type: 'number' },
          { field: 'revenue', label: 'Revenue', type: 'money' },
          { field: 'outstanding', label: 'Outstanding', type: 'money' },
          { field: 'status', label: 'Status', type: 'status' },
        ]
      : [
          { field: 'name', label: 'Vendor', type: 'link', route: '/vendors', idField: 'id' },
          { field: 'type', label: 'Type' },
          { field: 'phone', label: 'Phone' },
          { field: 'transactions', label: 'Transactions', type: 'number' },
          { field: 'spend', label: 'Ledger spend', type: 'money' },
          { field: 'status', label: 'Status', type: 'status' },
        ];
}
