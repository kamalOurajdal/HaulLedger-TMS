import { TableSort } from '../../shared/components/table-sorting';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TabsModule } from 'primeng/tabs';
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
import { LOAD_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { SHARED } from '../../shared/components/ui';
import { requestState } from '../../shared/utils/request-state';
import { CustomersService } from '../customers/customers.service';
import { TripsService } from '../trips/trips.service';
import { LoadTable } from './load-table/load-table';
import { Load } from './loads.models';
import { LoadsService } from './loads.service';
import { SkeletonModule } from 'primeng/skeleton';

@Component({
  selector: 'app-loads',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    DatePickerModule,
    InputTextModule,
    SelectModule,
    TabsModule,
    IconFieldModule,
    InputIconModule,
    ...SHARED,
    LoadTable,
    SkeletonModule,
  ],
  templateUrl: './loads.html',
})
export class Loads {
  loadService = inject(LoadsService);
  actionsService = inject(ActionsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  private readonly customerFilterService = inject(CustomersService);
  private readonly dispatchFilterService = inject(TripsService);

  search = signal('');
  profitability = signal<string | null>(null);
  origin = signal('');
  destination = signal('');
  dates = signal<Date[] | null>(null);
  statuses = [...LOAD_STATUSES];
  readonly refreshTick = signal(0);

  readonly pageChanges = new Subject<{ page: number; pageSize: number }>();
  private readonly refreshChanges = toObservable(this.refreshTick);

  filtered = computed(() => this.readLoads());
  readonly filterOptions = signal<Record<string, string[]>>({});

  readonly loading = computed(() => this.listState()?.loading ?? true);
  readonly error = computed(() => this.listState()?.error ?? '');
  readonly meta = computed(
    () => this.listState()?.value?.meta ?? { page: 1, pageSize: 10, total: 0, totalPages: 0 },
  );

  private readonly resetChoices = effect(() => {
    this.auth.company();
    this.filterOptions.set({});
    this.openedFilters.clear();
  });

  refresh() {
    this.refreshTick.update((n) => n + 1);
  }

  ngOnInit() {
    this.actionsService.saved
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refresh());
  }

  private readonly companyChanges = toObservable(this.auth.company);

  readonly sort = signal<TableSort>({});
  private readonly sortChanges = toObservable(this.sort);
  readonly columnFilter = signal('');
  private readonly filtersQuery = computed(() => ({
    ...{
      search: this.search(),
      origin: this.origin(),
      destination: this.destination(),
      dateFrom: this.dates()?.[0]?.toISOString(),
      dateTo: this.dates()?.[1]?.toISOString(),
    },
    columnFilters: this.columnFilter(),
  }));

  private readonly filters$ = toObservable(this.filtersQuery).pipe(
    debounceTime(350),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  readonly listState = toSignal(
    combineLatest([this.filters$, this.companyChanges, this.sortChanges]).pipe(
      switchMap(([query, , sort]) =>
        combineLatest([
          this.pageChanges.pipe(startWith({ page: 1, pageSize: 10 })),
          this.refreshChanges,
        ]).pipe(
          switchMap(([page]) =>
            requestState(this.loadService.list({ ...query, ...sort, ...page })),
          ),
        ),
      ),
    ),
  );

  readonly statsState = toSignal(
    combineLatest([this.filters$, toObservable(this.refreshTick), this.companyChanges]).pipe(
      switchMap(([query]) => requestState(this.loadService.stats(query))),
    ),
  );

  readonly statistics = computed(() => this.statsState()?.value);
  readonly statsError = computed(() => this.statsState()?.error ?? '');
  readonly statsLoading = computed(() => this.statsState()?.loading ?? true);
  readonly readLoads = computed<Load[]>(() => this.listState()?.value?.data ?? []);

  private readonly openedFilters = new Set<string>();
  openFilter(field: string) {
    if (this.openedFilters.has(field)) return;
    this.openedFilters.add(field);
    switch (field) {
      case 'customer':
        this.customerFilterService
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
      case 'dispatch':
        this.dispatchFilterService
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
    }
  }

  reset() {
    this.search.set('');
    this.profitability.set(null);
    this.origin.set('');
    this.destination.set('');
    this.dates.set(null);
  }
}
