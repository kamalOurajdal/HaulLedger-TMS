import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { Table, TableFilterEvent, TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { ActionsService } from '../../../core/services/actions.service';
import { Page } from '../../../data-access/http/api-client';
import { TableColumnFilter } from '../../../shared/components/table-column-filter';
import {
  FilterableColumn,
  activeColumnFilters,
  buildColumnFilters,
  prepareTableRows,
  serializeColumnFilters,
} from '../../../shared/components/table-filtering';
import { EmptyState, StatusBadge } from '../../../shared/components/ui';
import { loadView } from '../../../shared/utils/view-rows';
import { Load, LoadStatus } from '../loads.models';
import { SkeletonModule } from 'primeng/skeleton';
import { TableSort, tableSort, tableSortField } from '../../../shared/components/table-sorting';
import { MenuItem } from 'primeng/api';
import { MenuModule } from 'primeng/menu';
import { LifecycleActionsService } from '../../../core/services/lifecycle-actions.service';
import { LoadsService } from '../loads.service';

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
    SkeletonModule,
    MenuModule,
  ],
  templateUrl: './load-table.html',
})
export class LoadTable {
  loading = input(false);
  skeletonRowCount = input(10);
  protected readonly skeletonRows = computed(() =>
    Array.from({ length: this.skeletonRowCount() }, () => ({})),
  );
  meta = input<Page<unknown>['meta']>({ page: 1, pageSize: 10, total: 0, totalPages: 0 });
  serverPaged = input(false);
  serverSorted = input(false);
  sort = input<TableSort>({});
  sortChange = output<TableSort>();
  sortField = computed(() => tableSortField(this.sort(), this.columns()));
  filterOptions = input<Record<string, string[]>>({});
  pageChange = output<{ page: number; pageSize: number }>();
  columnFilters = output<string>();
  filterOpened = output<string>();
  actionsService = inject(ActionsService);
  lifecycleService = inject(LifecycleActionsService);
  loadService = inject(LoadsService);

  router = inject(Router);
  loads = input<Load[]>([]);
  paginate = input(true);
  table = viewChild(Table);
  activeFilters = signal(0);
  columns = computed<FilterableColumn[]>(() => [
    { field: 'loadNumber', label: 'Load #' },
    { field: 'customer', label: 'Customer' },
    { field: 'origin', label: 'Origin' },
    { field: 'destination', label: 'Destination' },
    { field: 'rate', label: 'Rate', type: 'money' },
    { field: 'miles', label: 'Est. miles', type: 'number' },
    { field: 'rpm', label: 'Est. RPM', type: 'money' },
    { field: 'status', label: 'Status', type: 'status' },
    { field: 'dispatch', label: 'Dispatch', filter: { type: 'select' } },
  ]);

  menuItems(load: Load): MenuItem[] {
    return [
      {
        visible: load.status === LoadStatus.AVAILABLE || load.status === LoadStatus.DRAFT,
        label: 'Dispatch',
        icon: 'pi pi-arrow-right',
        command: () => this.actionsService.open('Dispatch Load', load.id),
      },
      {
        label: 'Edit',
        icon: 'pi pi-pencil',
        command: () => this.actionsService.open('Edit Load', load.id),
      },
      // ...this.lifecycleService.menuItems('loads', load),
      {
        label: 'Cancel',
        icon: 'pi pi-times',
        command: () => this.lifecycleService.open('loads', load, load.loadNumber, 'cancel'),
      },
      {
        label: 'Delete',
        icon: 'pi pi-trash',
        command: () => this.actionsService.confirm(
          'Are you sure you want to delete this load?', 
          () => this.loadService.delete(load.id).subscribe({
            next: (res) => this.actionsService.notify('Load deleted successfully'),
            error: (res) => {
              this.actionsService.notify(res.message || 'Failed to delete load', 'Error', 'error')
              
            },
          })),
        linkClass: '!text-(--danger)',
      },
    ];
  }

  rows = computed(() =>
    this.loads().map((load) => {
      const row = loadView(load);
      return { ...row, rpm: Number(row.rate) / (row.miles || 1) };
    }),
  );
  filters = computed(() =>
    buildColumnFilters(this.columns(), this.rows(), {
      resource: 'loads',
      records: this.filterOptions(),
    }),
  );
  listLoading = computed(() => this.loading());
  tableRows = computed(() => prepareTableRows(this.rows(), this.columns()));

  onFilter(event: TableFilterEvent) {
    this.activeFilters.set(activeColumnFilters(event.filters));
    if (!this.serverPaged()) return;
    const filters = serializeColumnFilters(event.filters, this.columns());
    this.columnFilters.emit(filters.length ? JSON.stringify(filters) : '');
  }

  clearFilters() {
    this.table()?.clear();
    this.activeFilters.set(0);
    if (this.serverPaged()) this.columnFilters.emit('');
    if (this.serverPaged() || this.serverSorted()) this.sortChange.emit({});
  }

  onSort(event: { field?: string; order?: number }) {
    if (!this.serverPaged() && !this.serverSorted()) return;
    const sort = tableSort(event, this.columns());
    if (sort.sortBy !== this.sort().sortBy || sort.sortOrder !== this.sort().sortOrder)
      this.sortChange.emit(sort);
  }

  open(id: string, event: Event) {
    if ((event.target as HTMLElement).closest('button,a,p-button')) return;
    this.router.navigate(['/loads', id]);
  }

  onPage(event: PaginatorState) {
    this.pageChange.emit({
      page: (event.page ?? 0) + 1,
      pageSize: event.rows ?? this.meta().pageSize,
    });
  }
}
