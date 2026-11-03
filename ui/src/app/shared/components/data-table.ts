import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { ResourceActionsService } from '../../core/services/resource-actions.service';
import { LifecycleActionsService } from '../../core/services/lifecycle-actions.service';
import { ApiRecord } from '../../data-access/http/api-types';
import { ResourceFilterValue } from './resource-filters/resource-filter-registry';
import { filterQuery, valueFromFilterQuery } from './resource-filters/resource-filter-state';
import { TableSort } from './table-sorting';
import { SHARED } from './ui';
import { AppRessource } from '../../core/config/domain-options';
import { ColumnValuePipe } from '../pipes/column-value.pipe';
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
    MenuModule,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    SkeletonModule,
    TableModule,
    ...SHARED,
    ColumnValuePipe,
  ],
  templateUrl: './data-table.html',
})
export class DataTable<T extends ApiRecord = ApiRecord> {
  readonly lifecycleActions = inject(LifecycleActionsService);
  readonly resourceActions = inject(ResourceActionsService);
  actions = input<MenuItem[] | ((row: T) => MenuItem[])>([]);
  readonly rowActions = input<((row: T) => MenuItem[])>();
  menuItems(row: T): MenuItem[] {
    const configured = this.rowActions();
    if (configured) return configured(row);
    const custom = this.actions();
    const extra = typeof custom === 'function' ? custom(row) : custom;
    return [
      ...extra,
      ...this.resourceActions
        .menuItems(this.actionResource(), row)
        .filter(
          (item) =>
            item.label !== this.action() && !extra.some((custom) => custom.label === item.label),
        ),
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
    ];
  }

  readonly actionResource = computed(() =>
    this.resource() === AppRessource.EXPENCE_CATEGORIES
      ? 'expense-categories'
      : this.resource().toLowerCase().replaceAll('_', '-'),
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
  action = input('');
  readonly hasActions = computed(
    () => !!this.action() || this.rows().some((row) => this.menuItems(row).length > 0),
  );
  activate = output<T>();
  listLoading = this.loading;
  protected readonly skeletonRows = computed(() =>
    Array.from({ length: this.skeletonRowCount() }, () => ({})),
  );
  tableRows = this.rows;
}
