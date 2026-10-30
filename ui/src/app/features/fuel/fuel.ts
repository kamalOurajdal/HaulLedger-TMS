import { map } from 'rxjs';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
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
  startWith,
  switchMap,
} from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { DataTable } from '../../shared/components/data-table';
import { fuelColumns } from '../../shared/components/domain-columns';
import { MetricBars } from '../../shared/components/metric-bars';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { resourceFilterState } from '../../shared/components/resource-filters/resource-filter-state';
import { SHARED } from '../../shared/components/ui';
import { requestState } from '../../shared/utils/request-state';
import { fuelRow } from '../../shared/utils/view-rows';
import { FuelTransaction } from './fuel.models';
import { FuelService } from './fuel.service';
import { AppRessource } from '../../core/config/domain-options';

@Component({
  selector: 'app-fuel',
  imports: [
    RemotePageState,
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
  resource = AppRessource.FUEL;
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  readonly resourceFilters = resourceFilterState(this.resource);
  private readonly filtersQuery = computed(() => ({
    ...{
      search: this.query(),
    },
    ...this.resourceFilters.query(),
  }));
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
  readonly readFuels = computed<FuelTransaction[]>(() => this.listState()?.value?.data ?? []);

  a = inject(ActionsService);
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
