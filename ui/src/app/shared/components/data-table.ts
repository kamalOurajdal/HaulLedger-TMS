import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { LifecycleActionsService } from '../../core/services/lifecycle-actions.service';
import { lifecycleResource } from '../../domain/models/lifecycle';
import {
  RESOURCE_FILTERS,
  ResourceFilterValue,
  ResourceName,
} from './resource-filters/resource-filter-registry';
import { filterQuery, valueFromFilterQuery } from './resource-filters/resource-filter-state';

import { TableSort } from './table-sorting';
import { SHARED } from './ui';
export interface Column {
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
  readonly filterResource = computed(() =>
    Object.hasOwn(RESOURCE_FILTERS, this.resource()) ? (this.resource() as ResourceName) : null,
  );
  readonly resourceFilterValue = computed(() =>
    this.filterResource()
      ? valueFromFilterQuery(this.filterResource()!, this.sort())
      : ({
          filters: [],
          sortBy: this.sort().sortBy ?? '',
          sortOrder: this.sort().sortOrder ?? 'desc',
        } as ResourceFilterValue),
  );
  readonly standaloneSortOptions = computed(() => [
    { value: '', label: 'Default order' },
    ...this.columns().map((c) => ({ value: c.field, label: c.label })),
  ]);
  applyResourceFilters(value: ResourceFilterValue) {
    this.sortChange.emit(
      this.filterResource()
        ? filterQuery(this.filterResource()!, value)
        : { sortBy: value.sortBy || undefined, sortOrder: value.sortOrder },
    );
  }
  loading = input(false);
  skeletonRowCount = input(10);
  serverSorted = input(false);
  sort = input<TableSort>({});
  sortChange = output<TableSort>();
  resource = input('');
  rows = input<any[]>([]);
  columns = input<Column[]>([]);
  action = input('');
  readonly hasLifecycle = computed(
    () =>
      !!lifecycleResource(this.resource()) &&
      this.rows().some((row) => this.lifecycleActions.menuItems(this.resource(), row).length),
  );
  activate = output<any>();
  listLoading = this.loading;
  protected readonly skeletonRows = computed(() =>
    Array.from({ length: this.skeletonRowCount() }, () => ({})),
  );
  tableRows = this.rows;
}
