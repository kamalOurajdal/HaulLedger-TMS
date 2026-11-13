import { computed, effect, inject, linkedSignal, Signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { AppRessource } from '../../../core/config/domain-options';
import {
  AppliedFilter,
  FilterDefinition,
  FilterOperator,
  RESOURCE_FILTERS,
  ResourceFilterValue,
} from './resource-filter-registry';

export function defaultFilterValue(resource: AppRessource): ResourceFilterValue {
  return {
    filters: RESOURCE_FILTERS[resource].defaultFilters.map((f) => ({
      ...f,
      value: Array.isArray(f.value) ? [...f.value] : f.value,
    })),
    ...RESOURCE_FILTERS[resource].defaultSort,
  };
}
const present = (value: unknown) => value !== null && value !== undefined && value !== '';
export function validFilter(def: FilterDefinition, filter: AppliedFilter): boolean {
  const valid = (value: unknown) =>
    def.type === 'number'
      ? typeof value === 'number' && Number.isFinite(value)
      : def.type === 'date'
        ? typeof value === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(value) &&
          !Number.isNaN(Date.parse(value)) &&
          new Date(value).toISOString().slice(0, 10) === value
        : typeof value === 'string' && value.trim().length > 0 && value.length <= 200;
  if (!def.operators.includes(filter.operator)) return false;
  if (def.type === 'multi-select')
    return (
      Array.isArray(filter.value) &&
      filter.value.length > 0 &&
      filter.value.every((v) => def.options?.some((o) => o.value === v))
    );
  if (filter.operator === 'between')
    return (
      (present(filter.value) || present(filter.end)) &&
      (!present(filter.value) || valid(filter.value)) &&
      (!present(filter.end) || valid(filter.end)) &&
      (!present(filter.value) || !present(filter.end) || filter.value! <= filter.end!)
    );
  return valid(filter.value);
}
export function sanitizeFilterValue(resource: AppRessource, raw: unknown): ResourceFilterValue {
  const defaults = defaultFilterValue(resource);
  if (!raw || typeof raw !== 'object') return defaults;
  const value = raw as Partial<ResourceFilterValue>;
  const sortBy =
    typeof value.sortBy === 'string' && value.sortBy.startsWith('report.')
      ? value.sortBy.slice(7)
      : value.sortBy;
  const config = RESOURCE_FILTERS[resource];
  const filters: AppliedFilter[] = [];
  if (Array.isArray(value.filters))
    for (const item of value.filters) {
      if (!item || typeof item !== 'object' || filters.some((f) => f.field === item.field))
        continue;
      const def = config.filters.find((f) => f.key === item.field);
      if (def && validFilter(def, item))
        filters.push({
          field: item.field,
          operator: item.operator,
          value: item.value,
          ...(present(item.end) ? { end: item.end } : {}),
        });
    }
  return {
    filters,
    sortBy: config.sorts.some((s) => s.value === sortBy) ? sortBy! : defaults.sortBy,
    sortOrder: value.sortOrder === 'asc' ? 'asc' : 'desc',
  };
}
export function filterQuery(resource: AppRessource, value: ResourceFilterValue) {
  value = sanitizeFilterValue(resource, value);
  const config = RESOURCE_FILTERS[resource];
  const filters = value.filters.flatMap((f) => {
    const date = config.filters.find((d) => d.key === f.field)?.type === 'date';
    if (f.operator === 'between')
      return [
        ...(present(f.value) ? [{ field: f.field, matchMode: 'gte', value: f.value }] : []),
        ...(present(f.end) ? [{ field: f.field, matchMode: 'lte', value: f.end }] : []),
      ];
    const matchMode = date
      ? ((
          { equals: 'dateIs', gt: 'dateAfter', lt: 'dateBefore' } as Partial<Record<string, string>>
        )[f.operator] ?? f.operator)
      : f.operator;
    return [{ field: f.field, matchMode, value: f.value }];
  });
  return {
    filters: filters.length ? JSON.stringify(filters) : '',
    sortBy: value.sortBy,
    sortOrder: value.sortOrder,
  };
}

/** One applied state drives the request and URL; drafts live only in the drawer. */
export function resourceFilterState(
  resource: AppRessource,
  options: {
    url?: boolean | Signal<boolean>;
    defaults?: ResourceFilterValue | Signal<ResourceFilterValue>;
    excluded?: Signal<readonly string[]>;
  } = {},
) {
  const route = inject(ActivatedRoute);
  const router = inject(Router);
  const key = `${resource}.filters`;
  const defaults = computed(() =>
    typeof options.defaults === 'function'
      ? options.defaults()
      : (options.defaults ?? defaultFilterValue(resource)),
  );
  const usesUrl = () => (typeof options.url === 'function' ? options.url() : options.url !== false);
  const clean = (raw: unknown) => {
    const result = sanitizeFilterValue(resource, raw);
    return {
      ...result,
      filters: result.filters.filter((f) => !options.excluded?.().includes(f.field)),
    };
  };
  const parse = (raw: string | null) => {
    if (!raw) return clean(defaults());
    try {
      return clean(JSON.parse(raw));
    } catch {
      return clean(defaults());
    }
  };
  const value = linkedSignal(() => {
    const baseline = defaults();
    const url = usesUrl();
    return untracked(() => (url ? parse(route.snapshot.queryParamMap.get(key)) : clean(baseline)));
  });
  route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
    if (usesUrl()) value.set(parse(params.get(key)));
  });
  // Removing a scope must not resurrect an old, previously hidden user filter.
  effect(() => {
    const excluded = options.excluded?.() ?? [];
    value.update((current) => ({
      ...current,
      filters: current.filters.filter((f) => !excluded.includes(f.field)),
    }));
  });
  const apply = (next: ResourceFilterValue) => {
    const sanitized = clean(next);
    value.set(sanitized);
    if (usesUrl())
      void router.navigate([], {
        relativeTo: route,
        queryParamsHandling: 'merge',
        queryParams: {
          [key]:
            JSON.stringify(sanitized) === JSON.stringify(clean(defaults()))
              ? null
              : JSON.stringify(sanitized),
        },
      });
  };
  return {
    value: computed(() => clean(value())),
    query: computed(() => filterQuery(resource, clean(value()))),
    apply,
    reset: () => apply(clean(defaults())),
  };
}

/** Adapt existing related-list query signals without introducing another request stream. */
export function valueFromFilterQuery(
  resource: AppRessource,
  query: { filters?: string; sortBy?: string; sortOrder?: 'asc' | 'desc' },
): ResourceFilterValue {
  const result = { ...defaultFilterValue(resource), ...query, filters: [] as AppliedFilter[] };
  if (!query.filters) return sanitizeFilterValue(resource, result);
  try {
    const raw: unknown = JSON.parse(query.filters);
    if (!Array.isArray(raw)) return sanitizeFilterValue(resource, result);
    for (const item of raw) {
      if (!item || typeof item !== 'object' || typeof item.field !== 'string') continue;
      const existing = result.filters.find((f) => f.field === item.field);
      if (item.matchMode === 'gte' || item.matchMode === 'lte') {
        const filter: AppliedFilter = existing ?? {
          field: item.field,
          operator: 'between' as const,
          value: null,
        };
        if (item.matchMode === 'gte') filter.value = item.value;
        else filter.end = item.value;
        if (!existing) result.filters.push(filter);
      } else
        result.filters.push({
          field: item.field,
          operator:
            (
              { dateIs: 'equals', dateAfter: 'gt', dateBefore: 'lt' } as Record<
                string,
                FilterOperator
              >
            )[item.matchMode] ?? item.matchMode,
          value: item.value,
        });
    }
  } catch {
    return sanitizeFilterValue(resource, result);
  }
  return sanitizeFilterValue(resource, result);
}
