import { CommonModule, DOCUMENT } from '@angular/common';
import {
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  viewChildren,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { AppRessource } from '../../core/config/domain-options';
import { ApiRecord } from '../../data-access/http/api-types';
import { ColumnValuePipe } from '../pipes/column-value.pipe';
import { HasAccessPipe } from '../pipes/has-access.pipe';
import { ResourceFilterValue } from './resource-filters/resource-filter-registry';
import { filterQuery, valueFromFilterQuery } from './resource-filters/resource-filter-state';
import { TableSort } from './table-sorting';
import { SHARED } from './ui';
import { Popover, PopoverModule } from 'primeng/popover';

export interface TableAction<T = any> {
  icon: string;
  tooltip: string;
  severity?: 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast';
  variant?: 'outlined' | 'text';
  allowedRoles?: string[];
  onClick: (row: T) => void;
  visible?: (row: T) => boolean;
  disabled?: (row: T) => boolean;
}

export interface Column<T = any> {
  field: string;
  label: string;
  type?: string;
  idField?: string;
  route?: string;
  maxLength?: number;
  valueGetter?: (row: T) => unknown;
}
@Component({
  selector: 'app-data-table',
  imports: [
    HasAccessPipe,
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
  private readonly actionMenus = viewChildren(Popover);

  // constructor() {
  //   const document = inject(DOCUMENT);
  //   const destroyRef = inject(DestroyRef);
  //   afterNextRender(() => {
  //     // Capture outside clicks even when another overlay trigger stops propagation.
  //     const dismissOutside = (event: MouseEvent) => {
  //       const target = event.target as Node | null;
  //       for (const menu of this.actionMenus()) {
  //         if (
  //           menu.overlayVisible() &&
  //           !menu.container?.contains(target) &&
  //           !menu.target?.contains(target)
  //         ) {
  //           menu.hide();
  //         }
  //       }
  //     };
  //     document.addEventListener('click', dismissOutside, true);
  //     destroyRef.onDestroy(() => document.removeEventListener('click', dismissOutside, true));
  //   });
  // }

  actions = input<TableAction<T>[]>([]);
  readonly filterResource = computed(
    () =>
      (this.resource() === 'expense-categories'
        ? AppRessource.EXPENCE_CATEGORIES
        : this.resource().toUpperCase().replaceAll('-', '_') || AppRessource.TRIPS) as AppRessource,
  );
  readonly sortOptions = computed(() =>
    this.resource()
      ? undefined
      : this.columns().map((column) => ({ label: column.label, value: column.field })),
  );
  readonly resourceFilterValue = computed(() =>
    this.resource()
      ? valueFromFilterQuery(this.filterResource(), this.sort())
      : {
          filters: [],
          sortBy: this.sort().sortBy ?? this.columns()[0]?.field ?? '',
          sortOrder: this.sort().sortOrder ?? 'desc',
        },
  );

  applyResourceFilters(value: ResourceFilterValue) {
    this.sortChange.emit(
      this.resource()
        ? filterQuery(this.filterResource(), value)
        : { sortBy: value.sortBy, sortOrder: value.sortOrder },
    );
  }
  loading = input(false);
  skeletonRowCount = input(10);
  serverSorted = input(false);
  sort = input<TableSort>({});
  sortChange = output<TableSort>();
  resource = input<string>('');
  rows = input<T[]>([]);
  columns = input<Column[]>([]);
  listLoading = this.loading;
  protected readonly skeletonRows = computed(() =>
    Array.from({ length: this.skeletonRowCount() }, () => ({})),
  );
}
