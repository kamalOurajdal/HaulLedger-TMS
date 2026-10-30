import { lifecycleResource } from '../../domain/models/lifecycle';
import { CommonModule } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MenuModule } from 'primeng/menu';
import { MenuItem } from 'primeng/api';
import { LifecycleActionsService } from '../../core/services/lifecycle-actions.service';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { Table, TableFilterEvent, TableModule } from 'primeng/table';
import { TableColumnFilter } from './table-column-filter';
import {
  FilterableColumn,
  activeColumnFilters,
  buildColumnFilters,
  prepareTableRows,
  serializeColumnFilters,
} from './table-filtering';
import { SHARED } from './ui';
import { TableSort, tableSort, tableSortField } from './table-sorting';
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
    MenuModule,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    SkeletonModule,
    TableModule,
    TableColumnFilter,
    ...SHARED,
  ],
  templateUrl: './data-table.html',
})
export class DataTable {
  readonly lifecycleActions = inject(LifecycleActionsService);
  menuItems(row: any): MenuItem[] {
    return [
      ...(this.action()
        ? [
            {
              label: this.action(),
              icon: this.action().toLowerCase().startsWith('edit')
                ? 'pi pi-pencil'
                : 'pi pi-arrow-right',
              command: () => this.activate.emit(row),
            },
          ]
        : []),
      ...this.lifecycleActions.menuItems(this.resource(), row),
    ];
  }
  loading = input(false);
  skeletonRowCount = input(10);
  serverFiltered = input(false);
  serverSorted = input(false);
  sort = input<TableSort>({});
  sortChange = output<TableSort>();
  sortField = computed(() => tableSortField(this.sort(), this.columns()));
  resource = input('');
  filterOptions = input<Record<string, string[]>>({});
  columnFilters = output<string>();
  filterOpened = output<string>();
  rows = input<any[]>([]);
  columns = input<Column[]>([]);
  action = input('');
  readonly hasLifecycle = computed(
    () =>
      !!lifecycleResource(this.resource()) &&
      this.rows().some((row) => this.lifecycleActions.menuItems(this.resource(), row).length),
  );
  activate = output<any>();
  table = viewChild(Table);
  activeFilters = signal(0);
  filters = computed(() =>
    buildColumnFilters(this.columns(), this.rows(), {
      resource: this.resource(),
      records: this.filterOptions(),
    }),
  );
  listLoading = this.loading;
  protected readonly skeletonRows = computed(() =>
    Array.from({ length: this.skeletonRowCount() }, () => ({})),
  );
  tableRows = computed(() => prepareTableRows(this.rows(), this.columns()));

  constructor() {
    let previous = '';
    effect(() => {
      const schema = JSON.stringify(this.columns());
      if (previous && previous !== schema) this.clearFilters();
      previous = schema;
    });
  }
  onFilter(event: TableFilterEvent) {
    this.activeFilters.set(activeColumnFilters(event.filters));
    if (!this.serverFiltered()) return;
    const filters = serializeColumnFilters(event.filters, this.columns());
    this.columnFilters.emit(filters.length ? JSON.stringify(filters) : '');
  }

  onSort(event: { field?: string; order?: number }) {
    if (!this.serverSorted() && !this.serverFiltered()) return;
    const sort = tableSort(event, this.columns());
    if (sort.sortBy !== this.sort().sortBy || sort.sortOrder !== this.sort().sortOrder)
      this.sortChange.emit(sort);
  }

  clearFilters() {
    this.table()?.clear();
    this.activeFilters.set(0);
    if (this.serverFiltered()) this.columnFilters.emit('');
    if (this.serverSorted() || this.serverFiltered()) this.sortChange.emit({});
  }
}
