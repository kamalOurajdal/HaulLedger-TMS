import { map } from 'rxjs';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TabsModule } from 'primeng/tabs';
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
import { resourceFilterState } from '../../shared/components/resource-filters/resource-filter-state';
import { SHARED } from '../../shared/components/ui';
import { requestState } from '../../shared/utils/request-state';
import { Load } from './loads.models';
import { LoadsService } from './loads.service';
import { AppRessource } from '../../core/config/domain-options';
import { Column, DataTable } from '../../shared/components/data-table';
import { loadView } from '../../shared/utils/view-rows';
import { loadColumns } from '../../shared/components/domain-columns';

@Component({
  selector: 'app-loads',
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    DatePickerModule,
    InputTextModule,
    SelectModule,
    TabsModule,
    IconFieldModule,
    InputIconModule,
    ...SHARED,
    SkeletonModule,
    DataTable
],
  templateUrl: './loads.html',
})
export class Loads {
  loadService = inject(LoadsService);
  actionsService = inject(ActionsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);

  search = signal('');
  readonly refreshTick = signal(0);

  readonly pageChanges = new Subject<{ page: number; pageSize: number }>();
  private readonly refreshChanges = toObservable(this.refreshTick);

  filtered = computed(() => this.readLoads());

  resource = AppRessource.LOADS;

  readonly loading = computed(() => this.listState()?.loading ?? true);
  readonly error = computed(() => this.listState()?.error ?? '');
  readonly meta = computed(
    () => this.listState()?.value?.meta ?? { page: 1, pageSize: 10, total: 0, totalPages: 0 },
  );

  loadColumns = loadColumns;

  rows = computed(() => this.readLoads().map((t) => loadView(t)));

  refresh() {
    this.refreshTick.update((n) => n + 1);
  }

  ngOnInit() {
    this.actionsService.saved
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refresh());
  }

  private readonly companyChanges = toObservable(this.auth.company);

  readonly resourceFilters = resourceFilterState(this.resource);
  private readonly filtersQuery = computed(() => ({
    ...{
      search: this.search(),
    },
    ...this.resourceFilters.query(),
  }));

  private readonly filters$ = toObservable(this.filtersQuery).pipe(
    debounceTime(350),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  readonly listState = toSignal(
    combineLatest([this.filters$, this.companyChanges]).pipe(
      switchMap(([query]) =>
        combineLatest([
          this.pageChanges.pipe(startWith({ page: 1, pageSize: 10 })),
          this.refreshChanges,
        ]).pipe(switchMap(([page]) => requestState(this.loadService.list({ ...query, ...page })))),
      ),
    ),
  );

  private readonly dataFilters$ = this.filters$.pipe(
    map(({ sortBy, sortOrder, ...filters }) => filters),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
  );
  readonly statsState = toSignal(
    combineLatest([this.dataFilters$, toObservable(this.refreshTick), this.companyChanges]).pipe(
      switchMap(([query]) => requestState(this.loadService.stats(query))),
    ),
  );

  readonly statistics = computed(() => this.statsState()?.value);
  readonly statsError = computed(() => this.statsState()?.error ?? '');
  readonly statsLoading = computed(() => this.statsState()?.loading ?? true);
  readonly readLoads = computed<Load[]>(() => this.listState()?.value?.data ?? []);
}
