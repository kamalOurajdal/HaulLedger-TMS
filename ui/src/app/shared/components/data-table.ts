import { WorkspaceService } from '../../core/services/workspace.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Table, TableModule, TableFilterEvent } from 'primeng/table';
import { TableColumnFilter } from './table-column-filter';
import {
  FilterableColumn,
  buildColumnFilters,
  prepareTableRows,
  activeColumnFilters,
  serializeColumnFilters,
} from './table-filtering';
import {
  Component,
  input,
  output,
  inject,
  computed,
  signal,
  effect,
  viewChild,
} from '@angular/core';
import { SHARED } from './ui';
import { WorkspaceRepository } from '../../data-access/http/workspace.repository';
export interface Column extends FilterableColumn {
  field: string;
  label: string;
  type?: 'money' | 'date' | 'status' | 'load' | 'truck' | 'number' | 'link';
  route?: string;
  idField?: string;
}
@Component({
  selector: 'app-data-table',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    TableModule,
    TableColumnFilter,
    ...SHARED,
  ],
  templateUrl: './data-table.html',
})
export class DataTable {
  data = inject(WorkspaceService);
  repository = inject(WorkspaceRepository);
  rows = input<any[]>([]);
  columns = input<Column[]>([]);
  action = input('');
  activate = output<any>();
  table = viewChild(Table);
  activeFilters = signal(0);
  serverFiltered = computed(
    () =>
      !this.repository.detailId() &&
      ![
        '',
        'dashboard',
        'profitability',
        'reports',
        'ifta',
        'settings',
        'onboarding',
        'integrations',
        'analyze',
      ].includes(this.repository.resource()),
  );
  filters = computed(() => {
    const cache = this.data.repository ?? this.repository;
    return buildColumnFilters(this.columns(), this.rows(), {
      resource: this.repository.resource(),
      records: {
        customer: cache.all<{ name: string }>('customers').map((row) => row.name),
        vendor: cache.all<{ name: string }>('vendors').map((row) => row.name),
        driver: cache
          .all<{ fullName?: string; firstName?: string; lastName?: string }>('drivers')
          .map((row) => row.fullName || [row.firstName, row.lastName].filter(Boolean).join(' ')),
        truck: cache
          .all<{ unitNumber?: string; name?: string }>('trucks')
          .map((row) => row.unitNumber || row.name || ''),
        trailer: cache.all<{ unitNumber?: string }>('trailers').map((row) => row.unitNumber || ''),
        category: cache.all<{ name: string }>('expenseCategories').map((row) => row.name),
        trip: cache.all<{ tripNumber: string }>('trips').map((row) => row.tripNumber),
        load: cache.all<{ loadNumber: string }>('loads').map((row) => row.loadNumber),
      },
    });
  });
  tableRows = computed(() => prepareTableRows(this.rows(), this.columns()));

  constructor() {
    // A different schema (for example IFTA fuel vs mileage) cannot reuse old filter fields.
    let previous = '';
    const fetched = new Set<string>();
    const related: Record<string, string> = {
      customer: 'customers',
      vendor: 'vendors',
      driver: 'drivers',
      truck: 'trucks',
      trailer: 'trailers',
      category: 'expense-categories',
      trip: 'trips',
      load: 'loads',
    };
    effect(() => {
      const schema = JSON.stringify(this.columns());
      if (previous && previous !== schema) this.clearFilters();
      previous = schema;
      if (!this.serverFiltered()) return;
      for (const field of this.columns().map((column) => column.field)) {
        const resource = related[field];
        if (!resource || fetched.has(resource)) continue;
        fetched.add(resource);
        void this.repository.options(resource, '', '', { pageSize: 100 });
      }
    });
  }

  onFilter(event: TableFilterEvent) {
    this.activeFilters.set(activeColumnFilters(event.filters));
    if (!this.serverFiltered()) return;
    const filters = serializeColumnFilters(event.filters, this.columns());
    void this.repository.setColumnFilters(filters.length ? JSON.stringify(filters) : '');
  }

  clearFilters() {
    this.table()?.clear();
    this.activeFilters.set(0);
    if (this.serverFiltered()) void this.repository.setColumnFilters('');
  }
}
