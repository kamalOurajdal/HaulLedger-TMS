import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, Observable, of, Subject, throwError } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { ApiClient } from '../../data-access/http/api-client';
import { LoadDetail } from './load-details/load-detail';
import { Loads } from './loads';
const page = { data: [], meta: { page: 1, pageSize: 10, total: 0, totalPages: 0 } };
describe('Loads component subscriptions', () => {
  const company = signal({ id: 'company-1' });
  let get: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    company.set({ id: 'company-1' });
    get = vi.fn((path: string) =>
      of(
        path.endsWith('/stats')
          ? {}
          : path === 'loads/load-1'
            ? { data: { id: 'load-1' }, financials: {} }
            : page,
      ),
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { navigate: vi.fn(() => Promise.resolve(true)) } },
        { provide: ApiClient, useValue: { get } },
        { provide: AuthStore, useValue: { company, user: signal({ role: 'OWNER' }) } },
        { provide: ActionsService, useValue: { saved: new Subject<void>() } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: new BehaviorSubject(convertToParamMap({ id: 'load-1' })),
            queryParamMap: new BehaviorSubject(convertToParamMap({})),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    });
  });
  afterEach(() => vi.useRealTimers());
  it('debounces filters for 350ms, cancels old requests, and pages without refetching stats', async () => {
    const cancelled = vi.fn();
    get.mockImplementation((path: string) =>
      path.endsWith('/stats') ? of({}) : new Observable(() => cancelled),
    );
    const screen = TestBed.runInInjectionContext(() => new Loads());
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(350);
    expect(get).toHaveBeenCalledTimes(2);
    screen.search.set('Ac');
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(200);
    screen.search.set('Acme');
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(349);
    expect(get).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(cancelled).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('loads', expect.objectContaining({ search: 'Acme', page: 1 }));
    const statsCalls = () => get.mock.calls.filter(([path]) => path === 'loads/stats').length;
    expect(statsCalls()).toBe(2);
    screen.pageChanges.next({ page: 2, pageSize: 10 });
    expect(statsCalls()).toBe(2);
    expect(get).toHaveBeenLastCalledWith(
      'loads',
      expect.objectContaining({ search: 'Acme', page: 2 }),
    );
  });
  it('applies resource filters atomically and resets pagination', async () => {
    const screen = TestBed.runInInjectionContext(() => new Loads());
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(350);
    expect(get.mock.calls.map((call) => call[0])).toEqual(['loads', 'loads/stats']);
    screen.pageChanges.next({ page: 3, pageSize: 10 });
    screen.resourceFilters.apply({
      filters: [{ field: 'rpm', operator: 'equals', value: 3 }],
      sortBy: 'rpm',
      sortOrder: 'desc',
    });
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(350);
    expect(get).toHaveBeenCalledWith(
      'loads',
      expect.objectContaining({
        page: 1,
        sortBy: 'rpm',
        filters: '[{"field":"rpm","matchMode":"equals","value":3}]',
      }),
    );
    expect(
      get.mock.calls.filter((call) => call[0] === 'customers' || call[0] === 'trips'),
    ).toHaveLength(0);
  });
  it('requests a tab once, retains it between switches, and invalidates on refresh or record change', () => {
    const screen = TestBed.runInInjectionContext(() => new LoadDetail());
    TestBed.tick();
    expect(get).toHaveBeenCalledExactlyOnceWith('loads/load-1');
    screen.selectedTab.set('Documents');
    TestBed.tick();
    expect(get).toHaveBeenCalledWith(
      'documents',
      expect.objectContaining({ loadId: 'load-1', page: 1 }),
    );
    screen.selectedTab.set('Overview');
    TestBed.tick();
    screen.selectedTab.set('Documents');
    TestBed.tick();
    expect(get.mock.calls.filter((call) => call[0] === 'documents')).toHaveLength(1);
    screen.refresh();
    TestBed.tick();
    expect(get.mock.calls.filter((call) => call[0] === 'documents')).toHaveLength(2);
    (TestBed.inject(ActivatedRoute).paramMap as BehaviorSubject<unknown>).next(
      convertToParamMap({ id: 'load-2' }),
    );
    TestBed.tick();
    expect(get).toHaveBeenCalledWith('documents', expect.objectContaining({ loadId: 'load-2' }));
  });
  it('clears the old page as a company change starts its replacement', async () => {
    get.mockReturnValueOnce(of({ ...page, data: [{ id: 'old' }] }));
    const screen = TestBed.runInInjectionContext(() => new Loads());
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(350);
    expect(screen.readLoads()).toHaveLength(1);
    get.mockReturnValue(new Observable(() => {}));
    company.set({ id: 'company-2' });
    TestBed.tick();
    expect(screen.readLoads()).toEqual([]);
    expect(screen.loading()).toBe(true);
  });
  it('refreshes only its own service with the current page and filters after a dialog save', async () => {
    const screen = TestBed.runInInjectionContext(() => new Loads());
    screen.search.set('Acme');
    screen.ngOnInit();
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(350);
    screen.pageChanges.next({ page: 4, pageSize: 25 });
    get.mockClear();
    TestBed.inject(ActionsService).saved.next();
    TestBed.tick();
    expect(get).toHaveBeenCalledWith(
      'loads',
      expect.objectContaining({ search: 'Acme', page: 4, pageSize: 25 }),
    );
    expect(get.mock.calls.map((call) => call[0]).sort()).toEqual(['loads', 'loads/stats']);
  });
  it('keeps a failed tab separate from its parent and retries without leaving a skeleton', () => {
    const screen = TestBed.runInInjectionContext(() => new LoadDetail());
    TestBed.tick();
    get.mockReturnValueOnce(throwError(() => new Error('Documents unavailable')));
    screen.selectedTab.set('Documents');
    TestBed.tick();
    expect(screen.readDetail()?.id).toBe('load-1');
    expect(screen.error()).toBe('');
    expect(screen.documentsState()).toMatchObject({
      loading: false,
      error: 'Documents unavailable',
    });
    screen.documentsPageChanges.next(1);
    expect(screen.documentsState()).toMatchObject({ loading: false, error: '', value: page });
  });
});
