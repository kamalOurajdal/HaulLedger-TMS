import { CommonModule } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { ActionsService } from '../../../core/services/actions.service';
import { LifecycleActionsService } from '../../../core/services/lifecycle-actions.service';
import { Page } from '../../../data-access/http/api-client';
import { Column } from '../../../shared/components/data-table';
import { ResourceFilterValue } from '../../../shared/components/resource-filters/resource-filter-registry';
import {
  filterQuery,
  valueFromFilterQuery,
} from '../../../shared/components/resource-filters/resource-filter-state';
import { ResourceFiltersComponent } from '../../../shared/components/resource-filters/resource-filters';
import { TableSort } from '../../../shared/components/table-sorting';
import { EmptyState, StatusBadge } from '../../../shared/components/ui';
import { loadView } from '../../../shared/utils/view-rows';
import { Load, LoadStatus } from '../loads.models';
import { LoadsService } from '../loads.service';

@Component({
  selector: 'app-load-table',
  imports: [
    ResourceFiltersComponent,
    CommonModule,
    RouterLink,
    ButtonModule,
    TableModule,
    PaginatorModule,
    TooltipModule,
    StatusBadge,
    EmptyState,
    SkeletonModule,
    MenuModule,
  ],
  templateUrl: './load-table.html',
})
export class LoadTable {
  readonly resourceFilterValue = computed(() => valueFromFilterQuery('loads', this.sort()));
  applyResourceFilters(value: ResourceFilterValue) {
    this.sortChange.emit(filterQuery('loads', value));
  }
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
  pageChange = output<{ page: number; pageSize: number }>();
  actionsService = inject(ActionsService);
  lifecycleService = inject(LifecycleActionsService);
  loadService = inject(LoadsService);

  router = inject(Router);
  loads = input<Load[]>([]);
  paginate = input(true);
  columns = computed<Column[]>(() => [
    { field: 'loadNumber', label: 'Load #' },
    { field: 'customer', label: 'Customer' },
    { field: 'origin', label: 'Origin' },
    { field: 'destination', label: 'Destination' },
    { field: 'rate', label: 'Rate', type: 'money' },
    { field: 'miles', label: 'Est. miles', type: 'number' },
    { field: 'rpm', label: 'Est. RPM', type: 'money' },
    { field: 'status', label: 'Status', type: 'status' },
    { field: 'dispatch', label: 'Dispatch' },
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
        command: () =>
          this.actionsService.confirm('Are you sure you want to delete this load?', () =>
            this.loadService.delete(load.id).subscribe({
              next: (res) => this.actionsService.notify('Load deleted successfully'),
              error: (res) => {
                this.actionsService.notify(
                  res.message || 'Failed to delete load',
                  'Error',
                  'error',
                );
              },
            }),
          ),
        linkClass: '!text-(--danger)',
      },
    ];
  }

  rows = computed(() =>
    this.loads().map((load) => {
      const row = loadView(load);
      return { ...row, rpm: load.rpm == null ? null : Number(load.rpm) };
    }),
  );
  listLoading = computed(() => this.loading());
  tableRows = computed(() =>
    this.rows().map((row, index) => ({ ...row, __source: this.loads()[index] })),
  );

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
