import { TableSort } from '../../shared/components/table-sorting';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import {
  Subject,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  shareReplay,
  skip,
  startWith,
  switchMap,
  takeUntil,
} from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { Column, DataTable } from '../../shared/components/data-table';
import { maintenanceColumns } from '../../shared/components/domain-columns';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { requestState } from '../../shared/utils/request-state';
import { maintenanceRow, recordLabel } from '../../shared/utils/view-rows';
import { VendorsService } from '../vendors/vendors.service';
import { MaintenanceRecord } from './maintenance.models';
import { MaintenanceService } from './maintenance.service';

@Component({
  selector: 'app-maintenance',
  imports: [RemotePageState, CommonModule, FormsModule, ButtonModule, ...SHARED, DataTable],
  templateUrl: './maintenance.html',
})
export class MaintenancePage {
  readonly recordLabel = recordLabel;
  data = inject(MaintenanceService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  private readonly resetChoices = effect(() => {
    this.auth.company();
    this.filterOptions.set({});
    this.openedFilters.clear();
  });
  readonly sort = signal<TableSort>({});
  private readonly sortChanges = toObservable(this.sort);
  readonly columnFilter = signal('');
  private readonly filtersQuery = computed(() => ({ ...{}, columnFilters: this.columnFilter() }));
  private readonly filters$ = toObservable(this.filtersQuery).pipe(
    debounceTime(350),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  readonly pageChanges = new Subject<{ page: number; pageSize: number }>();
  private readonly refreshChanges = toObservable(this.refreshTick);
  readonly listState = toSignal(
    combineLatest([this.filters$, this.companyChanges, this.sortChanges]).pipe(
      switchMap(([query, , sort]) =>
        combineLatest([
          this.pageChanges.pipe(startWith({ page: 1, pageSize: 10 })),
          this.refreshChanges,
        ]).pipe(
          switchMap(([page]) => requestState(this.data.list({ ...query, ...sort, ...page }))),
        ),
      ),
    ),
  );
  readonly statsState = toSignal(
    combineLatest([this.filters$, toObservable(this.refreshTick), this.companyChanges]).pipe(
      switchMap(([query]) => requestState(this.data.stats(query))),
    ),
  );
  readonly loading = computed(() => this.listState()?.loading ?? true);
  readonly error = computed(() => this.listState()?.error ?? '');
  readonly meta = computed(
    () => this.listState()?.value?.meta ?? { page: 1, pageSize: 10, total: 0, totalPages: 0 },
  );
  readonly statistics = computed(() => this.statsState()?.value);
  readonly statsError = computed(() => this.statsState()?.error ?? '');
  readonly statsLoading = computed(() => this.statsState()?.loading ?? true);
  readonly financials = computed(() => this.listState()?.value?.financials ?? {});
  readonly readMaintenance = computed<MaintenanceRecord[]>(
    () => this.listState()?.value?.data ?? [],
  );
  readonly schedulePages = new Subject<{ page: number; pageSize: number }>();
  readonly scheduleSort = signal<TableSort>({});
  readonly scheduleState = toSignal(
    combineLatest([
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.scheduleSort),
    ]).pipe(
      switchMap(([, , sort]) =>
        this.schedulePages.pipe(
          startWith({ page: 1, pageSize: 10 }),
          switchMap((page) => requestState(this.data.schedules({ ...page, ...sort }))),
        ),
      ),
    ),
  );
  readonly readSchedules = computed(() => this.scheduleState()?.value?.data ?? []);
  readonly filterOptions = signal<Record<string, string[]>>({});
  private readonly vendorFilterService = inject(VendorsService);
  private readonly openedFilters = new Set<string>();
  openFilter(field: string) {
    if (this.openedFilters.has(field)) return;
    this.openedFilters.add(field);
    switch (field) {
      case 'vendor':
        this.vendorFilterService
          .list({ pageSize: 100 })
          .pipe(takeUntil(this.companyChanges.pipe(skip(1))), takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (page) =>
              this.filterOptions.update((options) => ({
                ...options,
                [field]: page.data.map((row) => row.name),
              })),
            error: () => {
              this.openedFilters.delete(field);
            },
          });
        break;
    }
  }

  a = inject(ActionsService);
  history = computed(() => this.readMaintenance().map((m) => maintenanceRow(m)));
  schedule = computed(() =>
    this.readSchedules().map((s) => ({
      ...s,
      equipment: s.truckId ? this.recordLabel(s.truck) : this.recordLabel(s.trailer),
      due: s.nextDueDate || Number(s.nextDueMileage ?? 0).toLocaleString() + ' mi',
    })),
  );

  historyColumns = maintenanceColumns;
  scheduleColumns: Column[] = [
    { field: 'equipment', label: 'Equipment' },
    { field: 'serviceType', label: 'Service' },
    { field: 'due', label: 'Next due' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  log(row: any) {
    this.a.open('Add Maintenance', row.truckId || row.trailerId, {
      truckId: row.truckId ?? '',
      trailerId: row.trailerId ?? '',
      serviceType: row.serviceType ?? '',
    });
  }
}
