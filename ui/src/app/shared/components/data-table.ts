import { CommonModule } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { PopoverModule } from 'primeng/popover';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { AppRessource } from '../../core/config/domain-options';
import { ApiRecord } from '../../data-access/http/api-types';
import { ColumnValuePipe } from '../pipes/column-value.pipe';
import { PageMeta } from './base/resource-page.base';
import { ResourceFilterValue } from './resource-filters/resource-filter-registry';
import { filterQuery, valueFromFilterQuery } from './resource-filters/resource-filter-state';
import { TableSort } from './table-sorting';
import { SHARED } from './ui';

export interface TableAction<T = any> {
  icon: string;
  tooltip: string;
  severity?: 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast';
  variant?: 'outlined' | 'text';
  allowedRoles?: string[];
  onClick: (row: T) => void;
  visible?: (row: T) => boolean;
  disabled?: (row: T) => boolean;
  loading?: (row: T) => boolean;
}

export interface Column<T = any> {
  field: string;
  label: string;
  type?: string;
  idField?: string;
  route?: string;
  maxLength?: number;
  valueGetter?: (row: T) => unknown;
  /** Explicit opt-in for report columns that have a database sort key. */
  sortable?: boolean;
}
@Component({
  selector: 'app-data-table',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    SkeletonModule,
    TableModule,
    ...SHARED,
    ColumnValuePipe,
    PopoverModule,
  ],
  templateUrl: './data-table.html',
})
export class DataTable<T extends ApiRecord = ApiRecord> {
  loading = input(false);
  skeletonRowCount = input(10);
  serverSorted = input(false);
  meta = input<PageMeta>({ page: 1, pageSize: 10, total: 0, totalPages: 0 });
  sort = input<TableSort>({});
  sortChange = output<TableSort>();
  resource = input<string>('');
  rows = input<T[]>([]);
  columns = input<Column[]>([]);
  listLoading = this.loading;
  actions = input<TableAction<T>[]>([]);
  pageChange = output<{ page: number; pageSize: number }>();
  protected readonly skeletonRows = computed(() =>
    Array.from({ length: this.skeletonRowCount() }, () => ({})),
  );

  readonly filterResource = computed(
    () =>
      (this.resource() === 'expense-categories'
        ? AppRessource.EXPENCE_CATEGORIES
        : this.resource().toUpperCase().replaceAll('-', '_') || AppRessource.TRIPS) as AppRessource,
  );
  readonly sortOptions = computed(() =>
    this.resource()
      ? undefined
      : [
          { label: 'Created At', value: 'createdAt' },
          ...this.columns()
            .filter((column) => column.sortable)
            .map((column) => ({ label: column.label, value: column.field })),
        ],
  );
  readonly resourceFilterValue = computed(() =>
    this.resource()
      ? valueFromFilterQuery(this.filterResource(), this.sort())
      : {
          filters: [],
          sortBy: this.sortOptions()?.some((option) => option.value === this.sort().sortBy)
            ? this.sort().sortBy!
            : 'createdAt',
          sortOrder: this.sort().sortOrder ?? 'desc',
        },
  );

  applyResourceFilters(value: ResourceFilterValue) {
    this.sortChange.emit(
      this.resource()
        ? filterQuery(this.filterResource(), value)
        : {
            sortBy: this.sortOptions()?.some((option) => option.value === value.sortBy)
              ? value.sortBy
              : 'createdAt',
            sortOrder: value.sortOrder,
          },
    );
  }
}
