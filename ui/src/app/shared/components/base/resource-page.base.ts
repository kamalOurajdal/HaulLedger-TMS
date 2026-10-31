import { computed, Directive, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';

import {
  Observable,
  Subject,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  map,
  of,
  shareReplay,
  startWith,
  switchMap,
} from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { AppRessource } from '../../../core/config/domain-options';
import { resourceFilterState } from '../resource-filters/resource-filter-state';
import { requestState } from '../../utils/request-state';
import { Column } from '../data-table';
import { ResourceColumns } from '../domain-columns';

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PageResult<T> {
  data: T[];
  meta: PageMeta;
}

export type ResourceQuery = Record<string, unknown>;

export interface ResourcePageApi<T, TStats> {
  list(query: ResourceQuery): Observable<PageResult<T>>;
  stats(query: ResourceQuery): Observable<TStats>;
}

export type ObservableValue<T> = T extends Observable<infer R> ? R : never;

@Directive()
export abstract class ResourcePageBase<T, TStats> {
  // Dependencies
  readonly auth = inject(AuthStore);
  readonly actionsService = inject(ActionsService);

  // State
  readonly search = signal('');
  readonly pageChanges = new Subject<{
    page: number;
    pageSize: number;
  }>();

  protected readonly refreshTick = signal(0);

  // Configuration and derived state
  readonly resourceFilters;
  readonly listState;
  readonly statsState;
  readonly rows;
  readonly loading;
  readonly error;
  readonly meta;
  readonly statistics;
  readonly statsLoading;
  readonly statsError;
  readonly columns: Column[] = [];

  constructor(
    readonly resource: AppRessource,
    api: ResourcePageApi<T, TStats>,
    options: { loadStats?: boolean } = {},
  ) {
    this.resourceFilters = resourceFilterState(resource);

    this.columns = ResourceColumns[this.resource];

    // Query
    const filtersQuery = computed(() => ({
      search: this.search(),
      ...this.additionalFilters(),
      ...this.resourceFilters.query(),
    }));

    // Observable sources
    const companyChanges$ = toObservable(this.auth.company);
    const refreshChanges$ = toObservable(this.refreshTick);

    const pagination$ = this.pageChanges.pipe(startWith({ page: 1, pageSize: 10 }));

    const filters$ = toObservable(filtersQuery).pipe(
      debounceTime(350),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    const dataFilters$ = filters$.pipe(
      map(({ sortBy, sortOrder, ...filters }) => filters),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    );

    // List API
    this.listState = toSignal(
      combineLatest([filters$, companyChanges$]).pipe(
        switchMap(([query]) =>
          combineLatest([pagination$, refreshChanges$]).pipe(
            switchMap(([page]) => requestState(api.list({ ...query, ...page }))),
          ),
        ),
      ),
    );

    // Statistics API
    this.statsState = toSignal(
      options.loadStats === false
        ? of(undefined)
        : combineLatest([dataFilters$, refreshChanges$, companyChanges$]).pipe(
            switchMap(([query]) => requestState(api.stats(query))),
          ),
    );

    // List state
    this.rows = computed<T[]>(() => this.listState()?.value?.data ?? []);

    this.loading = computed(() => this.listState()?.loading ?? true);

    this.error = computed(() => this.listState()?.error ?? '');

    this.meta = computed(
      () =>
        this.listState()?.value?.meta ?? {
          page: 1,
          pageSize: 10,
          total: 0,
          totalPages: 0,
        },
    );

    // Statistics state
    this.statistics = computed(() => this.statsState()?.value);

    this.statsLoading = computed(() => this.statsState()?.loading ?? options.loadStats !== false);

    this.statsError = computed(() => this.statsState()?.error ?? '');

    // Refresh after saved actions
    this.actionsService.saved.pipe(takeUntilDestroyed()).subscribe(() => this.refresh());
  }

  refresh(): void {
    this.refreshTick.update((value) => value + 1);
  }

  /** Extra reactive filters for resource-specific controls. */
  protected additionalFilters(): ResourceQuery {
    return {};
  }
}
