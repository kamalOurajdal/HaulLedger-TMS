import { TableSort } from '../../shared/components/table-sorting';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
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
import { ActionsService } from '../../core/services/actions.service';
import { DataTable } from '../../shared/components/data-table';
import { fuelColumns } from '../../shared/components/domain-columns';
import { MetricBars } from '../../shared/components/metric-bars';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { RemoteSelect } from '../../shared/forms/remote-select';
import { requestState } from '../../shared/utils/request-state';
import { fuelRow } from '../../shared/utils/view-rows';
import { DriversService } from '../drivers/drivers.service';
import { LoadsService } from '../loads/loads.service';
import { TripsService } from '../trips/trips.service';
import { Truck } from '../trucks/trucks.models';
import { TrucksService } from '../trucks/trucks.service';
import { VendorsService } from '../vendors/vendors.service';
import { FuelTransaction } from './fuel.models';
import { FuelService } from './fuel.service';

@Component({
  selector: 'app-fuel',
  imports: [
    RemotePageState,
    RemoteSelect,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
    MetricBars,
  ],
  templateUrl: './fuel.html',
})
export class Fuel {
  data = inject(FuelService);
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
    this.trucksOptionRows.set([]);
    this.filterOptions.set({});
    this.openedFilters.clear();
  });
  readonly sort = signal<TableSort>({});
  private readonly sortChanges = toObservable(this.sort);
  readonly columnFilter = signal('');
  private readonly filtersQuery = computed(() => ({
    ...{
      search: this.query(),
      truckId: this.truck(),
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
  readonly readFuels = computed<FuelTransaction[]>(() => this.listState()?.value?.data ?? []);
  private readonly trucksService = inject(TrucksService);
  readonly trucksOptionRows = signal<Truck[]>([]);
  readonly readTrucks = computed<Truck[]>(() => this.trucksOptionRows());
  readonly trucksOptionsRequest = (search: string) =>
    this.trucksService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.trucksOptionRows.set(page.data)),
    );
  readonly filterOptions = signal<Record<string, string[]>>({});
  private readonly vendorFilterService = inject(VendorsService);
  private readonly driverFilterService = inject(DriversService);
  private readonly truckFilterService = inject(TrucksService);
  private readonly tripFilterService = inject(TripsService);
  private readonly loadFilterService = inject(LoadsService);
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
      case 'truck':
        this.truckFilterService
          .list({ pageSize: 100 })
          .pipe(takeUntil(this.companyChanges.pipe(skip(1))), takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (page) =>
              this.filterOptions.update((options) => ({
                ...options,
                [field]: page.data.map((row) => row.unitNumber),
              })),
            error: () => {
              this.openedFilters.delete(field);
            },
          });
        break;
      case 'trip':
        this.tripFilterService
          .list({ pageSize: 100 })
          .pipe(takeUntil(this.companyChanges.pipe(skip(1))), takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (page) =>
              this.filterOptions.update((options) => ({
                ...options,
                [field]: page.data.map((row) => row.tripNumber),
              })),
            error: () => {
              this.openedFilters.delete(field);
            },
          });
        break;
      case 'load':
        this.loadFilterService
          .list({ pageSize: 100 })
          .pipe(takeUntil(this.companyChanges.pipe(skip(1))), takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (page) =>
              this.filterOptions.update((options) => ({
                ...options,
                [field]: page.data.map((row) => row.loadNumber),
              })),
            error: () => {
              this.openedFilters.delete(field);
            },
          });
        break;
    }
  }

  a = inject(ActionsService);
  truck = signal('');
  query = signal('');
  rows = computed(() => this.readFuels().map((f) => fuelRow(f)));
  columns = fuelColumns;

  byState = computed(() =>
    [...new Set(this.rows().map((f) => f.state || 'Unknown'))].map((state) => ({
      label: state,
      value: this.rows()
        .filter((f) => (f.state || 'Unknown') === state)
        .reduce((s, f) => s + Number(f.totalAmount), 0),
    })),
  );
  byDate = computed(() =>
    [...new Set(this.rows().map((f) => f.date))].sort().map((date) => ({
      label: date.slice(5),
      value: this.rows()
        .filter((f) => f.date === date)
        .reduce((s, f) => s + Number(f.totalAmount), 0),
    })),
  );
}
