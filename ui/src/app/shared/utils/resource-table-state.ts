import { computed, Signal, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  Observable,
  of,
  startWith,
  Subject,
  switchMap,
} from 'rxjs';
import { AppRessource } from '../../core/config/domain-options';
import { PageResult, ResourceQuery } from '../components/base/resource-page.base';
import {
  AppliedFilter,
  RESOURCE_FILTERS,
  ResourceFilterValue,
} from '../components/resource-filters/resource-filter-registry';
import {
  defaultFilterValue,
  resourceFilterState,
} from '../components/resource-filters/resource-filter-state';
import { requestState } from './request-state';

export const sameQuery = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Both entity selectors and display-column filters must be hidden for a fixed relation. */
export function fixedFilterFields(fixed: ResourceQuery): string[] {
  return [
    ...new Set(
      Object.keys(fixed).flatMap((key) => [key, key.endsWith('Id') ? key.slice(0, -2) : key]),
    ),
  ];
}

/** Initial values seed editable controls. Reset returns to this baseline. */
export function initialFilterValue(
  resource: AppRessource,
  initial: ResourceQuery,
): ResourceFilterValue {
  const baseline = defaultFilterValue(resource);
  const filters: AppliedFilter[] = [...baseline.filters];
  for (const [key, value] of Object.entries(initial)) {
    const def = RESOURCE_FILTERS[resource].filters.find((f) => f.key === key);
    if (!def) continue;
    const range =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as { value: string; end: string })
        : undefined;
    const item: AppliedFilter = range
      ? { field: key, operator: 'between', value: range.value, end: range.end }
      : ({
          field: key,
          operator:
            def.type === 'multi-select'
              ? 'in'
              : def.operators.includes('equals')
                ? 'equals'
                : def.operators[0],
          value: def.type === 'multi-select' ? (Array.isArray(value) ? value : [value]) : value,
        } as AppliedFilter);
    const index = filters.findIndex((f) => f.field === key);
    if (index >= 0) filters[index] = item;
    else filters.push(item);
  }
  return { ...baseline, filters };
}

export function effectiveTableQuery(user: ResourceQuery, fixed: ResourceQuery): ResourceQuery {
  const hidden = fixedFilterFields(fixed);
  // Serialized column filters are also user input; never let them constrain a fixed field.
  const filters =
    typeof user['filters'] === 'string' && user['filters']
      ? (JSON.parse(user['filters']) as { field: string }[]).filter(
          (f) => !hidden.includes(f.field),
        )
      : [];
  return { ...user, filters: filters.length ? JSON.stringify(filters) : '', ...fixed };
}

/** The shared request pipeline for standalone and embedded resource lists. */
export function createResourceTableState<T, TPage extends PageResult<T> = PageResult<T>>(options: {
  resource: AppRessource;
  company: Signal<unknown>;
  fetch: (query: ResourceQuery) => Observable<TPage>;
  fixedFilters?: Signal<ResourceQuery>;
  initialFilters?: Signal<ResourceQuery>;
  defaults?: Signal<ResourceFilterValue>;
  url?: boolean | Signal<boolean>;
  additionalFilters?: () => ResourceQuery;
  refreshKey?: Signal<unknown>;
  pageSize?: number;
}) {
  const fixed = computed(() => options.fixedFilters?.() ?? {}, { equal: sameQuery });
  const excludedFields = computed(() => fixedFilterFields(fixed()));
  const defaults = computed(
    () =>
      options.defaults?.() ??
      initialFilterValue(options.resource, options.initialFilters?.() ?? {}),
    { equal: sameQuery },
  );
  const resourceFilters = resourceFilterState(options.resource, {
    url: options.url ?? false,
    defaults,
    excluded: excludedFields,
  });
  const search = signal('');
  const debouncedSearch = toSignal(
    toObservable(search).pipe(debounceTime(350), distinctUntilChanged()),
    { initialValue: '' },
  );
  const query = computed(
    () =>
      effectiveTableQuery(
        { search: debouncedSearch(), ...options.additionalFilters?.(), ...resourceFilters.query() },
        fixed(),
      ),
    { equal: sameQuery },
  );
  const pageChanges = new Subject<{ page: number; pageSize: number }>();
  const refreshTick = signal(0);
  const revision = computed(() => [refreshTick(), options.refreshKey?.()]);
  const toObservableRevision = toObservable(revision);
  const context = computed(() => ({ company: options.company(), query: query() }));
  const state = toSignal(
    toObservable(context).pipe(
      switchMap(({ company, query }) => {
        // An unresolved relation is never an invitation to fetch the entire company list.
        if (
          !company ||
          Object.entries(fixed()).some(([key, value]) => key.endsWith('Id') && !value)
        )
          return of(undefined);
        return combineLatest([
          pageChanges.pipe(startWith({ page: 1, pageSize: options.pageSize ?? 10 })),
          toObservableRevision,
        ]).pipe(
          switchMap(([page]) => requestState(options.fetch({ ...query, ...page, ...fixed() }))),
        );
      }),
    ),
  );
  return {
    search,
    resourceFilters,
    excludedFields,
    query,
    pageChanges,
    state,
    refresh: () => refreshTick.update((tick) => tick + 1),
    rows: computed(() => state()?.value?.data ?? []),
    loading: computed(() => state()?.loading ?? true),
    error: computed(() => state()?.error ?? ''),
    meta: computed(
      () => state()?.value?.meta || { page: 1, pageSize: 10, total: 0, totalPages: 0 },
    ),
  };
}
