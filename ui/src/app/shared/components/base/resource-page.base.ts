import { computed, Directive, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, of, switchMap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { requestState } from '../../utils/request-state';
import { createResourceTableState, sameQuery } from '../../utils/resource-table-state';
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

/** Compatibility for specialized inbox, category tree and fleet card pages.
 * All list requests use the same state mechanism as the resource tables.
 */
@Directive()
export abstract class ResourcePageBase<T, TStats> {
  readonly auth = inject(AuthStore);
  readonly actionsService = inject(ActionsService);
  protected readonly refreshTick = signal(0);
  readonly search;
  readonly pageChanges;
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
  readonly columns: Column[];
  constructor(
    readonly resource: AppRessource,
    api: ResourcePageApi<T, TStats>,
    options: { loadStats?: boolean } = {},
  ) {
    const table = createResourceTableState<T>({
      resource,
      company: this.auth.company,
      fetch: (q) => api.list(q),
      url: true,
      additionalFilters: () => this.additionalFilters(),
      refreshKey: this.refreshTick,
    });
    this.columns = ResourceColumns[resource];
    this.search = table.search;
    this.pageChanges = table.pageChanges;
    this.resourceFilters = table.resourceFilters;
    this.listState = table.state;
    this.rows = table.rows;
    this.loading = table.loading;
    this.error = table.error;
    this.meta = computed(() => table.meta() ?? { page: 1, pageSize: 10, total: 0, totalPages: 0 });
    const filters = computed(
      () => {
        const { sortBy, sortOrder, ...query } = table.query();
        return query;
      },
      { equal: sameQuery },
    );
    const context = computed(() => ({
      query: filters(),
      company: this.auth.company(),
      tick: this.refreshTick(),
    }));
    this.statsState = toSignal(
      toObservable(context).pipe(
        switchMap(({ query, company }) =>
          options.loadStats !== false && company ? requestState(api.stats(query)) : of(undefined),
        ),
      ),
    );
    this.statistics = computed(() => this.statsState()?.value);
    this.statsLoading = computed(() => this.statsState()?.loading ?? options.loadStats !== false);
    this.statsError = computed(() => this.statsState()?.error ?? '');
    this.actionsService.saved.pipe(takeUntilDestroyed()).subscribe(() => this.refresh());
  }
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  protected additionalFilters(): ResourceQuery {
    return {};
  }
}
