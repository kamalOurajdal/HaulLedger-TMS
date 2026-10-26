import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { Column, DataTable } from '../../shared/components/data-table';
import { SHARED } from '../../shared/components/ui';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { CustomersService } from './customers.service';

import { ENTITY_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: CustomersService }],
  selector: 'app-customers',
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './customers.html',
})
export class Customers {
  private remoteFilters = bindRemoteFilters(() => ({
    search: this.query(),
    status: this.status()?.toUpperCase().replaceAll(' ', '_'),
  }));
  data = inject(CustomersService);
  a = inject(ActionsService);
  kind: 'customers' | 'vendors' = 'customers';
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
