import { TableSort } from '../../shared/components/table-sorting';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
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
  tap,
} from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { SETTLEMENT_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { Column, DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { RemoteSelect } from '../../shared/forms/remote-select';
import { requestState } from '../../shared/utils/request-state';
import { recordLabel } from '../../shared/utils/view-rows';
import { Driver } from '../drivers/drivers.models';
import { DriversService } from '../drivers/drivers.service';
import { DriverSettlement } from './settlements.models';
import { SettlementsService } from './settlements.service';

@Component({
  selector: 'app-settlements',
  imports: [
    RemotePageState,
    RemoteSelect,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './settlements.html',
})
export class Settlements {
  readonly recordLabel = recordLabel;
  data = inject(SettlementsService);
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
    this.driversOptionRows.set([]);
    this.filterOptions.set({});
    this.openedFilters.clear();
  });
  readonly sort = signal<TableSort>({});
  private readonly sortChanges = toObservable(this.sort);
  readonly columnFilter = signal('');
  private readonly filtersQuery = computed(() => ({
    ...{
      driverId: this.driver(),
      status: this.status(),
    },
    columnFilters: this.columnFilter(),
  }));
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
  private readonly driversService = inject(DriversService);
  readonly driversOptionRows = signal<Driver[]>([]);
  readonly readDrivers = computed<Driver[]>(() => this.driversOptionRows());
  readonly readSettlements = computed<DriverSettlement[]>(
    () => this.listState()?.value?.data ?? [],
  );
  readonly driversOptionsRequest = (search: string) =>
    this.driversService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.driversOptionRows.set(page.data)),
    );
  readonly filterOptions = signal<Record<string, string[]>>({});
  private readonly driverFilterService = inject(DriversService);
  private readonly openedFilters = new Set<string>();
  openFilter(field: string) {
    if (this.openedFilters.has(field)) return;
    this.openedFilters.add(field);
    switch (field) {
      case 'driver':
        this.driverFilterService
          .list({ pageSize: 100 })
          .pipe(takeUntil(this.companyChanges.pipe(skip(1))), takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (page) =>
              this.filterOptions.update((options) => ({
                ...options,
                [field]: page.data.map((row) => [row.firstName, row.lastName].join(' ')),
              })),
            error: () => {
              this.openedFilters.delete(field);
            },
          });
        break;
    }
  }

  a = inject(ActionsService);
  driver = signal('');
  status = signal('');
  statuses = [...SETTLEMENT_STATUSES];
  rows = computed(() =>
    this.readSettlements().map((s) => ({
      ...s,
      driver: this.recordLabel(s.driver),
      period: s.periodStart + ' → ' + s.periodEnd,
    })),
  );

  columns: Column[] = [
    {
      field: 'settlementNumber',
      idField: 'id',
      label: 'Settlement #',
      type: 'link',
      route: '/settlements',
    },
    { field: 'driver', label: 'Driver', type: 'link', route: '/drivers', idField: 'driverId' },
    { field: 'period', label: 'Period' },
    { field: 'grossPay', label: 'Load pay', type: 'money' },
    { field: 'reimbursements', label: 'Reimbursements', type: 'money' },
    { field: 'perDiem', label: 'Per diem', type: 'money' },
    { field: 'deductions', label: 'Deductions', type: 'money' },
    { field: 'netPay', label: 'Net pay', type: 'money' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
}
