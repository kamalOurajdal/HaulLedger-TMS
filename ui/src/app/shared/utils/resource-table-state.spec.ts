import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { AppRessource } from '../../core/config/domain-options';
import { PageResult, ResourceQuery } from '../components/base/resource-page.base';
import { ResourceFiltersComponent } from '../components/resource-filters/resource-filters';
import { createResourceTableState } from './resource-table-state';

const page = (id = 'row-1'): PageResult<{ id: string }> => ({
  data: [{ id }],
  meta: { page: 1, pageSize: 10, total: 40, totalPages: 4 },
});
describe('resource table state', () => {
  const company = signal<unknown>({ id: 'company-1' });
  const fixed = signal<ResourceQuery>({ driverId: 'driver-1' });
  const initial = signal<ResourceQuery>({});
  let fetch: ReturnType<
    typeof vi.fn<(query: ResourceQuery) => Observable<PageResult<{ id: string }>>>
  >;
  const create = () =>
    TestBed.runInInjectionContext(() =>
      createResourceTableState<{ id: string }>({
        resource: AppRessource.EXPENSES,
        company,
        fetch,
        fixedFilters: fixed,
        initialFilters: initial,
      }),
    );
  beforeEach(() => {
    vi.useFakeTimers();
    company.set({ id: 'company-1' });
    fixed.set({ driverId: 'driver-1' });
    initial.set({});
    fetch = vi.fn(() => of(page()));
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });
  it('applies fixed scope on the server, hides its controls/chips, and rejects user overrides', () => {
    const state = create();
    TestBed.tick();
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ driverId: 'driver-1', page: 1 }),
    );
    state.resourceFilters.apply({
      filters: [
        { field: 'driver', operator: 'equals', value: 'driver-2' },
        { field: 'amount', operator: 'gt', value: 10 },
      ],
      sortBy: 'amount',
      sortOrder: 'asc',
    });
    TestBed.tick();
    expect(state.resourceFilters.value().filters.map((f) => f.field)).toEqual(['amount']);
    expect(fetch).toHaveBeenLastCalledWith(
      expect.objectContaining({
        driverId: 'driver-1',
        filters: '[{"field":"amount","matchMode":"gt","value":10}]',
      }),
    );
    const fixture = TestBed.createComponent(ResourceFiltersComponent);
    fixture.componentRef.setInput('resource', AppRessource.EXPENSES);
    fixture.componentRef.setInput('value', state.resourceFilters.value());
    fixture.componentRef.setInput('excludedFields', state.excludedFields());
    expect(fixture.componentInstance.fields().some((f) => f.key === 'driver')).toBe(false);
    expect(fixture.componentInstance.active().some((f) => f.field === 'driver')).toBe(false);
    state.resourceFilters.reset();
    TestBed.tick();
    expect(fetch).toHaveBeenLastCalledWith(expect.objectContaining({ driverId: 'driver-1' }));
    expect(state.resourceFilters.value().filters).toEqual([]);
  });
  it('keeps scope during debounced search, sort, pagination, retry and refresh', async () => {
    const state = create();
    TestBed.tick();
    state.search.set('receipt');
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(349);
    TestBed.tick();
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    TestBed.tick();
    state.resourceFilters.apply({ filters: [], sortBy: 'amount', sortOrder: 'asc' });
    TestBed.tick();
    state.pageChanges.next({ page: 3, pageSize: 25 });
    expect(fetch).toHaveBeenLastCalledWith(
      expect.objectContaining({
        driverId: 'driver-1',
        page: 3,
        pageSize: 25,
        search: 'receipt',
        sortBy: 'amount',
      }),
    );
    fetch.mockReturnValueOnce(throwError(() => new Error('Unavailable')));
    state.refresh();
    TestBed.tick();
    expect(state.error()).toBe('Unavailable');
    expect(state.loading()).toBe(false);
    state.refresh();
    TestBed.tick();
    expect(state.error()).toBe('');
    expect(fetch.mock.calls.every(([q]) => q['driverId'] === 'driver-1')).toBe(true);
  });
  it('resets pagination and cancels old requests on scope changes without retaining stale rows', () => {
    const state = create();
    TestBed.tick();
    state.pageChanges.next({ page: 4, pageSize: 10 });
    const old = new Subject<PageResult<{ id: string }>>();
    const cancelled = vi.fn();
    fetch.mockReturnValueOnce(
      new Observable((sub) => {
        const subscription = old.subscribe(sub);
        return () => {
          cancelled();
          subscription.unsubscribe();
        };
      }),
    );
    state.refresh();
    TestBed.tick();
    expect(state.rows()).toEqual([]);
    fixed.set({ driverId: 'driver-2' });
    TestBed.tick();
    expect(cancelled).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenLastCalledWith(
      expect.objectContaining({ driverId: 'driver-2', page: 1 }),
    );
    old.next(page('stale'));
    expect(state.rows()).toEqual(page().data);
    const count = fetch.mock.calls.length;
    fixed.set({ driverId: 'driver-2' });
    TestBed.tick();
    expect(fetch).toHaveBeenCalledTimes(count);
  });
  it('seeds editable initial filters, preserves choices on equal input values, and resets to the latest baseline', () => {
    initial.set({ paidBy: 'DRIVER' });
    const state = create();
    TestBed.tick();
    expect(state.resourceFilters.value().filters).toContainEqual({
      field: 'paidBy',
      operator: 'in',
      value: ['DRIVER'],
    });
    state.resourceFilters.apply({ filters: [], sortBy: 'date', sortOrder: 'asc' });
    TestBed.tick();
    initial.set({ paidBy: 'DRIVER' });
    TestBed.tick();
    expect(state.resourceFilters.value().filters).toEqual([]);
    state.resourceFilters.reset();
    TestBed.tick();
    expect(state.resourceFilters.value().filters).toHaveLength(1);
    initial.set({ paidBy: 'COMPANY' });
    TestBed.tick();
    expect(state.resourceFilters.value().filters[0].value).toEqual(['COMPANY']);
    fixed.set({ driverId: 'driver-2' });
    TestBed.tick();
    expect(state.resourceFilters.value().filters[0].value).toEqual(['COMPANY']);
  });
  it('clears and cancels on tenant changes and never requests an unresolved fixed relation', () => {
    const state = create();
    TestBed.tick();
    fetch.mockReturnValue(new Observable(() => {}));
    company.set({ id: 'company-2' });
    TestBed.tick();
    expect(state.rows()).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(2);
    company.set(null);
    TestBed.tick();
    expect(state.rows()).toEqual([]);
    company.set({ id: 'company-3' });
    fixed.set({ driverId: '' });
    TestBed.tick();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('provides independent instances and works without any fixed filters', () => {
    fixed.set({});
    const first = create();
    const second = create();
    TestBed.tick();
    expect(fetch).toHaveBeenCalledTimes(2);
    first.resourceFilters.apply({
      filters: [{ field: 'amount', operator: 'gt', value: 99 }],
      sortBy: 'amount',
      sortOrder: 'asc',
    });
    TestBed.tick();
    expect(second.resourceFilters.value().filters).toEqual([]);
    expect(fetch.mock.calls.at(-1)?.[0]).not.toHaveProperty('driverId');
  });
});
