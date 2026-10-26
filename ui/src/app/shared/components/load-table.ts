import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { Table, TableFilterEvent, TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { ActionsService } from '../../core/services/actions.service';
import { Load } from '../../features/loads/loads.models';
import { injectRecordContext } from '../utils/record-context';
import { TableColumnFilter } from './table-column-filter';
import {
  FilterableColumn,
  activeColumnFilters,
  buildColumnFilters,
  prepareTableRows,
  serializeColumnFilters,
} from './table-filtering';
import { EmptyState, StatusBadge } from './ui';

@Component({
  selector: 'app-load-table',
  imports: [
    CommonModule,
    RouterLink,
    ButtonModule,
    TableModule,
    PaginatorModule,
    TableColumnFilter,
    TooltipModule,
    StatusBadge,
    EmptyState,
  ],
  templateUrl: './load-table.html',
})
export class LoadTable {
  private recordContext = injectRecordContext();
  get data() {
    return this.recordContext();
  }
  get repository() {
    return this.recordContext().repository;
  }
  actions = inject(ActionsService);
  router = inject(Router);
  loads = input<Load[]>([]);
  compact = input(true);
  paginate = input(true);
  table = viewChild(Table);
  activeFilters = signal(0);
  serverPaged = computed(
    () => this.paginate() && this.repository.resource() === 'loads' && !this.repository.detailId(),
  );
  columns = computed<FilterableColumn[]>(() => [
    { field: 'loadNumber', label: 'Load #' },
    { field: 'customer', label: 'Customer' },
    { field: 'origin', label: 'Origin' },
    { field: 'destination', label: 'Destination' },
    ...(!this.compact()
      ? [
          { field: 'stopCount', label: 'Stops', type: 'number' },
          { field: 'pickup', label: 'Pickup', type: 'date' },
          { field: 'delivery', label: 'Delivery', type: 'date' },
        ]
      : []),
    { field: 'rate', label: 'Rate', type: 'money' },
    { field: 'miles', label: 'Est. miles', type: 'number' },
    ...(!this.compact() ? [{ field: 'rpm', label: 'Est. RPM', type: 'money' }] : []),
    { field: 'status', label: 'Status', type: 'status' },
    { field: 'dispatch', label: 'Dispatch', filter: { type: 'select' } },
  ]);
  rows = computed(() =>
    this.loads().map((load) => {
      const row = this.data.loadView(load);
      return { ...row, rpm: Number(row.rate) / (row.miles || 1) };
    }),
  );
  filters = computed(() =>
    buildColumnFilters(this.columns(), this.rows(), {
      resource: 'loads',
      records: {
        customer: this.data.repository.all<{ name: string }>('customers').map((row) => row.name),
        dispatch: [
          // 'Not Dispatched',
          ...this.data.repository.all<{ tripNumber: string }>('trips').map((row) => row.tripNumber),
        ],
      },
    }),
  );
  tableRows = computed(() => prepareTableRows(this.rows(), this.columns()));

  constructor() {
    const fetched = new Set<string>();
    effect(() => {
      if (!this.serverPaged()) return;
      for (const resource of ['customers', 'trips'] as const) {
        if (fetched.has(resource)) continue;
        fetched.add(resource);
        void this.repository.options(resource, '', '', { pageSize: 100 });
      }
    });
  }

  onFilter(event: TableFilterEvent) {
    this.activeFilters.set(activeColumnFilters(event.filters));
    if (!this.serverPaged()) return;
    const filters = serializeColumnFilters(event.filters, this.columns());
    void this.repository.setColumnFilters(filters.length ? JSON.stringify(filters) : '');
  }

  clearFilters() {
    this.table()?.clear();
    this.activeFilters.set(0);
    if (this.serverPaged()) void this.repository.setColumnFilters('');
  }

  open(id: string, event: Event) {
    if ((event.target as HTMLElement).closest('button,a,p-button')) return;
    this.router.navigate(['/loads', id]);
  }

  onPage(event: PaginatorState) {
    this.repository.loadPage({
      ...this.repository.query(),
      page: (event.page ?? 0) + 1,
      pageSize: event.rows ?? this.repository.meta().pageSize,
    });
  }
}
