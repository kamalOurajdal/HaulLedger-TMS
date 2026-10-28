import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { combineLatest, of, switchMap } from 'rxjs';
import { TableSort } from '../../shared/components/table-sorting';
import { LoadsService } from '../loads/loads.service';
import { TripsService } from '../trips/trips.service';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { DataTable } from '../../shared/components/data-table';
import { tripColumns } from '../../shared/components/domain-columns';
import { MetricBars } from '../../shared/components/metric-bars';
import { SHARED } from '../../shared/components/ui';
import { financialSummary } from '../../shared/utils/financial-summary';
import { requestState } from '../../shared/utils/request-state';
import { loadView, tripRow } from '../../shared/utils/view-rows';
import { LoadTable } from '../loads/load-table/load-table';
import { Load } from '../loads/loads.models';
import { Trip } from '../trips/trips.models';
import { Truck } from '../trucks/trucks.models';
import { DashboardService } from './dashboard.service';
import { SkeletonModule } from 'primeng/skeleton';

@Component({
  selector: 'app-dashboard',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    ...SHARED,
    DataTable,
    LoadTable,
    MetricBars,
    SkeletonModule,
  ],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  data = inject(DashboardService);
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
  private readonly loadsService = inject(LoadsService);
  private readonly tripsService = inject(TripsService);
  readonly loadsSort = signal<TableSort>({});
  readonly tripsSort = signal<TableSort>({});
  readonly sortedLoads = toSignal(
    combineLatest([
      toObservable(this.loadsSort),
      this.companyChanges,
      toObservable(this.refreshTick),
    ]).pipe(
      switchMap(([sort]) =>
        sort.sortBy
          ? requestState(this.loadsService.list({ ...sort, pageSize: 5 }))
          : of(undefined),
      ),
    ),
  );
  readonly sortedTrips = toSignal(
    combineLatest([
      toObservable(this.tripsSort),
      this.companyChanges,
      toObservable(this.refreshTick),
    ]).pipe(
      switchMap(([sort]) =>
        sort.sortBy
          ? requestState(this.tripsService.list({ ...sort, pageSize: 5 }))
          : of(undefined),
      ),
    ),
  );
  readonly recentLoads = computed(() =>
    this.loadsSort().sortBy
      ? (this.sortedLoads()?.value?.data ?? [])
      : this.readLoads().slice(0, 5),
  );
  readonly dashboardState = toSignal(
    combineLatest([toObservable(this.refreshTick), this.companyChanges]).pipe(
      switchMap(() => requestState(this.data.overview())),
    ),
  );
  readonly dashboard = computed(() => this.dashboardState()?.value ?? {});
  readonly financials = computed(() => ({
    company: this.dashboard()['finance'],
    ...this.dashboard()['recentTrips']?.financials,
    ...this.dashboard()['recentLoads']?.financials,
  }));
  readonly loading = computed(() => this.dashboardState()?.loading ?? true);
  readonly error = computed(() => this.dashboardState()?.error ?? '');
  readonly readLoads = computed<Load[]>(
    () => (this.dashboard()['recentLoads']?.data ?? []) as Load[],
  );
  readonly readTrips = computed<Trip[]>(
    () => (this.dashboard()['recentTrips']?.data ?? []) as Trip[],
  );
  readonly readTrucks = computed<Truck[]>(() => [
    ...new Map(
      this.readTrips().flatMap((trip) =>
        trip.truck ? [[trip.truck.id, trip.truck] as const] : [],
      ),
    ).values(),
  ]);
  readonly readCompany = computed(() => ({
    id: '',
    name: '',
    email: '',
    dotNumber: '',
    mcNumber: '',
    address: '',
    ...this.auth.company(),
  }));
  readCompanyFinance() {
    return financialSummary(this.financials()['company']);
  }
  readLoadRows() {
    return this.readLoads().map((load) => this.readLoadView(load));
  }
  readLoadView(load: Load) {
    return loadView(load, this.financials());
  }

  a = inject(ActionsService);
  financial = computed(() => this.readCompanyFinance());
  recent = computed(() =>
    this.tripsSort().sortBy
      ? (this.sortedTrips()?.value?.data ?? []).map((t) =>
          tripRow(t, this.sortedTrips()?.value?.financials),
        )
      : [...this.readTrips()]
          .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))
          .slice(0, 5)
          .map((t) => tripRow(t, this.financials())),
  );
  tripColumns = tripColumns;
  profitLoads = computed(() =>
    [...this.readLoadRows()].sort((a, b) => b.profit - a.profit).slice(0, 4),
  );
  outstanding = computed(() => Number(this.dashboard()['outstandingBalance'] ?? 0));
  widgets = computed(() => [
    {
      title: 'Active trips',
      value: this.dashboard()['activeTrips'] ?? 0,
      icon: 'pi-directions',
      link: '/trips',
    },
    {
      title: 'Available loads',
      value: this.dashboard()['availableLoads'] ?? 0,
      icon: 'pi-box',
      link: '/loads',
    },
    {
      title: 'Invoices overdue',
      value: this.dashboard()['overdueInvoices'] ?? 0,
      icon: 'pi-clock',
      link: '/invoices',
    },
    {
      title: 'Settlements pending',
      value: this.dashboard()['openSettlements'] ?? 0,
      icon: 'pi-wallet',
      link: '/settlements',
    },
    {
      title: 'Maintenance due',
      value: this.dashboard()['maintenanceDue'] ?? 0,
      icon: 'pi-wrench',
      link: '/maintenance',
    },
  ]);
  bridge = computed(() => [
    { label: 'Gross revenue', value: this.financial().revenue },
    { label: 'Ledger expenses (includes fuel & maintenance)', value: this.financial().expenses },
    { label: 'Driver costs', value: this.financial().driverCost },
    { label: 'Allocated operating costs', value: this.financial().operatingCost },
    { label: 'Estimated profit', value: this.financial().profit },
  ]);
}
