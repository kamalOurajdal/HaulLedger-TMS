import { map } from 'rxjs';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import {
  Subject,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  shareReplay,
  startWith,
  switchMap,
} from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { Column, DataTable } from '../../shared/components/data-table';
import { maintenanceColumns } from '../../shared/components/domain-columns';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { resourceFilterState } from '../../shared/components/resource-filters/resource-filter-state';
import { SHARED } from '../../shared/components/ui';
import { requestState } from '../../shared/utils/request-state';
import { maintenanceRow, recordLabel } from '../../shared/utils/view-rows';
import { MaintenanceRecord } from './maintenance.models';
import { MaintenanceService } from './maintenance.service';
import { AppRessource } from '../../core/config/domain-options';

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
  AppRessource = AppRessource;
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  readonly resourceFilters = resourceFilterState(AppRessource.MAINTENANCE);
  private readonly filtersQuery = computed(() => ({ ...{}, ...this.resourceFilters.query() }));
  private readonly filters$ = toObservable(this.filtersQuery).pipe(
    debounceTime(350),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  readonly pageChanges = new Subject<{ page: number; pageSize: number }>();
  private readonly refreshChanges = toObservable(this.refreshTick);
  readonly listState = toSignal(
    combineLatest([this.filters$, this.companyChanges]).pipe(
      switchMap(([query]) =>
        combineLatest([
          this.pageChanges.pipe(startWith({ page: 1, pageSize: 10 })),
          this.refreshChanges,
        ]).pipe(switchMap(([page]) => requestState(this.data.list({ ...query, ...page })))),
      ),
    ),
  );
  private readonly dataFilters$ = this.filters$.pipe(
    map(({ sortBy, sortOrder, ...filters }) => filters),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
  );
  readonly statsState = toSignal(
    combineLatest([this.dataFilters$, toObservable(this.refreshTick), this.companyChanges]).pipe(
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
  readonly scheduleFilters = resourceFilterState(AppRessource.MAINTENANCE_SCHEDULES);
  readonly scheduleState = toSignal(
    combineLatest([
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.scheduleFilters.query),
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
