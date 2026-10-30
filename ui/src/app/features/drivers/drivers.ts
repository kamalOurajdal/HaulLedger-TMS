import { TableSort } from '../../shared/components/table-sorting';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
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
import { DRIVER_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { driverCompliance, formatPayConfig } from '../../core/utils/driver';
import { Column, DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { requestState } from '../../shared/utils/request-state';
import { recordLabel } from '../../shared/utils/view-rows';
import { Driver, DriverDefaults } from './drivers.models';
import { DriversService } from './drivers.service';

@Component({
  selector: 'app-drivers',
  imports: [
    RemotePageState,
    RouterLink,
    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './drivers.html',
})
export class Drivers {
  readonly recordLabel = recordLabel;
  data = inject(DriversService);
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
  readonly sort = signal<TableSort>({});
  private readonly sortChanges = toObservable(this.sort);
  readonly columnFilter = signal('');
  private readonly filtersQuery = computed(() => ({
    ...{
      search: this.query(),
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
  readonly readDrivers = computed<Driver[]>(() => this.listState()?.value?.data ?? []);
  readonly readDriverDefaults = computed<DriverDefaults>(() => ({
    defaultReimbursementPercent: this.auth.company()?.defaultReimbursementPercent ?? '100',
    defaultDeductionPercent: this.auth.company()?.defaultDeductionPercent ?? '100',
    complianceWarningDays: this.auth.company()?.complianceWarningDays ?? 60,
  }));
  readDriverMonthStats(id: string) {
    const row = this.financials()['driver-stats:' + id] ?? {};
    return {
      trips: Number(row['trips'] ?? 0),
      loads: Number(row['loads'] ?? 0),
      miles: Number(row['miles'] ?? 0),
      grossPay: Number(row['grossPay'] ?? 0),
      reimbursements: Number(row['reimbursements'] ?? 0),
      deductions: Number(row['deductions'] ?? 0),
      perDiem: Number(row['perDiem'] ?? 0),
    };
  }
  readGetActiveTripForDriver(id: string) {
    return this.readDrivers()
      .find((d) => d.id === id)
      ?.trip_driver?.find((t) => ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'].includes(t.status));
  }
  readIsDriverAvailable(id: string) {
    return (
      this.readDrivers().find((d) => d.id === id)?.status === 'ACTIVE' &&
      !this.readGetActiveTripForDriver(id)
    );
  }

  a = inject(ActionsService);
  query = signal('');
  status = signal('ACTIVE');
  statuses = [...DRIVER_STATUSES];
  rows = computed(() =>
    this.readDrivers().map((driver) => {
      const trip = this.readGetActiveTripForDriver(driver.id);
      const stats = this.readDriverMonthStats(driver.id);
      const compliance = driverCompliance(driver, this.readDriverDefaults().complianceWarningDays);
      return {
        ...driver,
        engagement: driver.engagementType,
        currentTruck: trip ? this.recordLabel(trip.truck) : 'Available',
        currentTrip: trip?.tripNumber || 'No Active Trip',
        tripId: trip?.id || '',
        truckId: trip?.truckId || '',
        loadsThisMonth: stats.loads,
        milesThisMonth: stats.miles,
        defaultPay: formatPayConfig(driver),
        compliance: compliance.label,
        availability: this.readIsDriverAvailable(driver.id)
          ? 'Available'
          : trip
            ? `On Trip ${trip.tripNumber}`
            : driver.status,
      };
    }),
  );
  filtered = computed(() => this.rows());

  columns: Column[] = [
    { field: 'firstName', label: 'Driver', type: 'link', route: '/drivers', idField: 'id' },
    { field: 'status', label: 'Status', type: 'status' },
    { field: 'engagement', label: 'Engagement' },
    { field: 'currentTruck', label: 'Current truck' },
    {
      field: 'currentTrip',
      label: 'Current trip',
      type: 'link',
      route: '/trips',
      idField: 'tripId',
    },
    { field: 'loadsThisMonth', label: 'Loads this month', type: 'number' },
    { field: 'milesThisMonth', label: 'Miles this month', type: 'number' },
    { field: 'defaultPay', label: 'Default pay' },
    { field: 'compliance', label: 'Compliance', type: 'status' },
  ];
}
