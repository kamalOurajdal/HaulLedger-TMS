import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { AuthStore } from '../core/auth/auth-store';
import { AppRessource } from '../core/config/domain-options';
import { ActionsService } from '../core/services/actions.service';
import { LifecycleActionsService } from '../core/services/lifecycle-actions.service';
import { ApiClient } from '../data-access/http/api-client';
import { invoiceColumns } from '../shared/components/domain-columns';
import { Customers } from './customers/customers';
import { Documents } from './documents/documents';
import { Drivers } from './drivers/drivers';
import { ExpenseCategories } from './expense-categories/expense-categories';
import { Fuel } from './fuel/fuel';
import { Inbox } from './inbox/inbox';
import { Invoices } from './invoices/invoices';
import { Loads } from './loads/loads';
import { MaintenancePage } from './maintenance/maintenance';
import { Payments } from './payments/payments';
import { Settlements } from './settlements/settlements';
import { Trailers } from './trailers/trailers';
import { Trucks } from './trucks/trucks';
import { Vendors } from './vendors/vendors';

const emptyPage = { data: [], meta: { page: 1, pageSize: 10, total: 30, totalPages: 3 } };
const pages = [
  { resource: 'loads', create: () => new Loads(), stats: true },
  { resource: 'customers', create: () => new Customers(), stats: false },
  { resource: 'vendors', create: () => new Vendors(), stats: false },
  { resource: 'fuel', create: () => new Fuel(), stats: true },
  { resource: 'drivers', create: () => new Drivers(), stats: true },
  { resource: 'trucks', create: () => new Trucks(), stats: true },
  { resource: 'trailers', create: () => new Trailers(), stats: true },
  { resource: 'documents', create: () => new Documents(), stats: false },
  { resource: 'payments', create: () => new Payments(), stats: true },
  { resource: 'settlements', create: () => new Settlements(), stats: true },
  { resource: 'expense-categories', create: () => new ExpenseCategories(), stats: false },
  { resource: 'inbox', create: () => new Inbox(), stats: false },
  { resource: 'maintenance', create: () => new MaintenancePage(), stats: true },
  { resource: 'invoices', create: () => new Invoices(), stats: true },
];

describe('resource page requests', () => {
  let get: ReturnType<typeof vi.fn>;
  let company: ReturnType<typeof signal<{ id: string }>>;
  let saved: Subject<void>;
  beforeEach(() => {
    vi.useFakeTimers();
    company = signal({ id: 'company-1' });
    saved = new Subject<void>();
    get = vi.fn((path: string) => of(path.endsWith('/stats') ? { total: 30 } : emptyPage));
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiClient, useValue: { get } },
        { provide: AuthStore, useValue: { company } },
        { provide: ActionsService, useValue: { saved } },
        { provide: LifecycleActionsService, useValue: { menuItems: vi.fn() } },
        { provide: Router, useValue: { navigate: vi.fn(() => Promise.resolve(true)) } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: new BehaviorSubject(convertToParamMap({})),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });
  async function flushFilters() {
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(350);
  }

  it('opens the document selected from a related table without depending on the current page', () => {
    const params = TestBed.inject(ActivatedRoute).queryParamMap as BehaviorSubject<
      ReturnType<typeof convertToParamMap>
    >;
    get.mockImplementation((path: string) =>
      of(
        path === 'documents/document-42'
          ? { data: { id: 'document-42', fileName: 'Receipt.pdf', type: 'OTHER' } }
          : emptyPage,
      ),
    );
    const screen = TestBed.runInInjectionContext(() => new Documents());
    params.next(convertToParamMap({ documentId: 'document-42' }));
    TestBed.tick();
    expect(get).toHaveBeenCalledWith('documents/document-42');
    expect(screen.current?.id).toBe('document-42');
    expect(screen.reviewOpen).toBe(true);
  });

  it.each(pages)(
    'preserves pagination, search, refresh and company changes for $resource',
    async ({ resource, create, stats }) => {
      const screen = TestBed.runInInjectionContext(() => create());
      await flushFilters();
      expect(screen.loading()).toBe(false);
      expect(screen.error()).toBe('');
      expect(screen.meta()).toEqual(emptyPage.meta);
      expect(screen.rows()).toEqual([]);
      expect(get).toHaveBeenCalledWith(
        resource,
        expect.objectContaining({ page: 1, pageSize: 10 }),
      );
      expect(get.mock.calls.filter(([path]) => path === resource + '/stats')).toHaveLength(
        stats ? 1 : 0,
      );
      expect(screen.statsLoading()).toBe(false);
      screen.pageChanges.next({ page: 3, pageSize: 10 });
      expect(get).toHaveBeenLastCalledWith(resource, expect.objectContaining({ page: 3 }));
      screen.search.set('test');
      await flushFilters();
      expect(get).toHaveBeenCalledWith(
        resource,
        expect.objectContaining({ page: 1, search: 'test' }),
      );
      screen.pageChanges.next({ page: 2, pageSize: 10 });
      get.mockClear();
      saved.next();
      TestBed.tick();
      expect(get.mock.calls.filter(([path]) => path === resource)).toHaveLength(1);
      expect(get).toHaveBeenCalledWith(
        resource,
        expect.objectContaining({ page: 2, search: 'test' }),
      );
      get.mockClear();
      company.set({ id: 'company-2' });
      TestBed.tick();
      expect(get).toHaveBeenCalledWith(
        resource,
        expect.objectContaining({ page: 1, search: 'test' }),
      );
      expect(get.mock.calls.filter(([path]) => path === resource + '/stats')).toHaveLength(
        stats ? 1 : 0,
      );
      TestBed.resetTestingModule();
      get.mockClear();
      saved.next();
      expect(get).not.toHaveBeenCalled();
    },
  );

  it('resets pagination on sorting without refetching statistics', async () => {
    const screen = TestBed.runInInjectionContext(() => new Loads());
    await flushFilters();
    screen.pageChanges.next({ page: 3, pageSize: 10 });
    screen.resourceFilters.apply({ filters: [], sortBy: 'loadNumber', sortOrder: 'asc' });
    await flushFilters();
    expect(get).toHaveBeenLastCalledWith(
      'loads',
      expect.objectContaining({ page: 1, sortBy: 'loadNumber', sortOrder: 'asc' }),
    );
    expect(get.mock.calls.filter(([path]) => path === 'loads/stats')).toHaveLength(1);
    const statsQuery = get.mock.calls.find(([path]) => path === 'loads/stats')?.[1];
    expect(statsQuery).not.toHaveProperty('sortBy');
    expect(statsQuery).not.toHaveProperty('sortOrder');
  });

  it.each([
    { resource: 'trucks', create: () => new Trucks() },
    { resource: 'trailers', create: () => new Trailers() },
  ])('preserves active fleet and status filters for $resource', async ({ resource, create }) => {
    const screen = TestBed.runInInjectionContext(() => create());
    await flushFilters();
    expect(get).toHaveBeenCalledWith(
      resource,
      expect.objectContaining({ purpose: 'active', status: undefined }),
    );
    screen.status.set('Out of service');
    await flushFilters();
    for (const path of [resource, resource + '/stats'])
      expect(get).toHaveBeenCalledWith(
        path,
        expect.objectContaining({ purpose: undefined, status: 'OUT_OF_SERVICE' }),
      );
  });

  it('preserves the inbox archive filter without fetching unused statistics', async () => {
    const screen = TestBed.runInInjectionContext(() => new Inbox());
    await flushFilters();
    screen.showArchived.set(true);
    await flushFilters();
    expect(get).toHaveBeenLastCalledWith(
      'inbox',
      expect.objectContaining({ purpose: 'archived', page: 1 }),
    );
    expect(get.mock.calls.some(([path]) => path === 'inbox/stats')).toBe(false);
  });

  it('refreshes maintenance schedules as well as service history after a save', async () => {
    const screen = TestBed.runInInjectionContext(() => new MaintenancePage());
    await flushFilters();
    screen.schedulePages.next({ page: 2, pageSize: 10 });
    expect(get).toHaveBeenLastCalledWith(
      'maintenance-schedules',
      expect.objectContaining({ page: 2 }),
    );
    get.mockClear();
    saved.next();
    TestBed.tick();
    for (const path of ['maintenance', 'maintenance/stats', 'maintenance-schedules'])
      expect(get.mock.calls.filter(([calledPath]) => calledPath === path)).toHaveLength(1);
  });

  it('uses invoice filters and columns', () => {
    const screen = TestBed.runInInjectionContext(() => new Invoices());
    expect(screen.resource).toBe(AppRessource.INVOICES);
    expect(screen.columns).toBe(invoiceColumns);
  });

  it('recovers from list errors on refresh', async () => {
    get.mockImplementation((path: string) =>
      path === 'loads' ? throwError(() => new Error('Unavailable')) : of({ total: 30 }),
    );
    const screen = TestBed.runInInjectionContext(() => new Loads());
    await flushFilters();
    expect(screen.error()).toBe('Unavailable');
    expect(screen.loading()).toBe(false);
    get.mockImplementation((path: string) =>
      of(path.endsWith('/stats') ? { total: 30 } : emptyPage),
    );
    screen.refresh();
    TestBed.tick();
    expect(screen.error()).toBe('');
    expect(screen.meta()).toEqual(emptyPage.meta);
  });
});
