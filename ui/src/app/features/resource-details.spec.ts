import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { BehaviorSubject, Observable, of, Subject, throwError } from 'rxjs';
import { AuthStore } from '../core/auth/auth-store';
import { ActionsService } from '../core/services/actions.service';
import { LifecycleActionsService } from '../core/services/lifecycle-actions.service';
import { ApiClient } from '../data-access/http/api-client';
import { CustomerDetail } from './customers/customer-detail/customer-detail';
import { DriverDetail } from './drivers/driver-detail/driver-detail';
import { ExpenseDetail } from './expenses/expense-detail/expense-detail';
import { FuelDetail } from './fuel/fuel-detail/fuel-detail';
import { InvoiceDetail } from './invoices/invoice-detail/invoice-detail';
import { LoadDetail } from './loads/load-details/load-detail';
import { SettlementDetail } from './settlements/settlement-detail/settlement-detail';
import { TrailerDetail } from './trailers/trailer-detail/trailer-detail';
import { TripDetail } from './trips/trip-detail/trip-detail';
import { TruckDetail } from './trucks/truck-detail/truck-detail';
import { VendorDetail } from './vendors/vendor-detail/vendor-detail';

const page = {
  data: [{ id: 'related-1' }],
  meta: { page: 1, pageSize: 10, total: 30, totalPages: 3 },
};
const documentPages = [
  { resource: 'loads', scope: 'loadId', create: () => new LoadDetail() },
  { resource: 'trips', scope: 'tripId', create: () => new TripDetail() },
  { resource: 'drivers', scope: 'driverId', create: () => new DriverDetail() },
  { resource: 'trucks', scope: 'truckId', create: () => new TruckDetail() },
  { resource: 'trailers', scope: 'trailerId', create: () => new TrailerDetail() },
  { resource: 'customers', scope: 'customerId', create: () => new CustomerDetail() },
  { resource: 'vendors', scope: 'vendorId', create: () => new VendorDetail() },
];
const details = [
  ...documentPages,
  { resource: 'expenses', create: () => new ExpenseDetail() },
  { resource: 'fuel', create: () => new FuelDetail() },
  { resource: 'invoices', create: () => new InvoiceDetail() },
  { resource: 'settlements', create: () => new SettlementDetail() },
];

describe('resource detail pages', () => {
  let get: ReturnType<typeof vi.fn>;
  let company: ReturnType<typeof signal<{ id: string } | null>>;
  let params: BehaviorSubject<ParamMap>;
  let saved: Subject<void>;
  let menuItems: ReturnType<typeof vi.fn>;

  const response = (path: string) =>
    path.includes('/')
      ? {
          data: {
            id: path.split('/')[1],
            companyId: 'company-1',
            notes: 'Saved notes',
            invoiceLineItem_invoice: [
              { id: 'line-1', loadId: 'load-1', load: { loadNumber: 'L-1' } },
              { id: 'line-2', loadId: 'load-2', load: { loadNumber: 'L-2' } },
            ],
          },
        }
      : page;

  beforeEach(() => {
    company = signal({ id: 'company-1' });
    params = new BehaviorSubject(convertToParamMap({ id: 'record-1' }));
    saved = new Subject<void>();
    menuItems = vi.fn(() => []);
    get = vi.fn((path: string) => of(response(path)));
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthStore, useValue: { company, user: signal({ role: 'OWNER' }) } },
        { provide: ActionsService, useValue: { saved } },
        { provide: LifecycleActionsService, useValue: { menuItems } },
        { provide: ApiClient, useValue: { get } },
        { provide: Router, useValue: { navigate: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: params, snapshot: { paramMap: params.value } },
        },
      ],
    });
  });

  afterEach(() => TestBed.resetTestingModule());

  it.each(details)(
    'loads and refreshes only the $resource detail and routes lifecycle actions correctly',
    ({ resource, create }) => {
      const screen = TestBed.runInInjectionContext(() => create());
      TestBed.tick();
      expect(get).toHaveBeenCalledExactlyOnceWith(resource + '/record-1');
      expect(screen.readDetail()?.id).toBe('record-1');
      expect(screen.loading()).toBe(false);
      expect(screen.error()).toBe('');
      const record = { id: 'record-1' };
      screen.lifecycleMenuItems(record);
      expect(menuItems).toHaveBeenCalledWith(screen.resource, record);
      get.mockClear();
      saved.next();
      TestBed.tick();
      expect(get).toHaveBeenCalledExactlyOnceWith(resource + '/record-1');
      params.next(convertToParamMap({ id: 'record-2' }));
      TestBed.tick();
      expect(get).toHaveBeenLastCalledWith(resource + '/record-2');
      expect(screen.readDetail()?.id).toBe('record-2');
      get.mockClear();
      company.set({ id: 'company-2' });
      TestBed.tick();
      expect(get).toHaveBeenCalledExactlyOnceWith(resource + '/record-2');
      TestBed.resetTestingModule();
      get.mockClear();
      saved.next();
      expect(get).not.toHaveBeenCalled();
    },
  );

  it.each(details)(
    'clears stale $resource data during replacement requests and recovers from errors',
    ({ create }) => {
      const screen = TestBed.runInInjectionContext(() => create());
      TestBed.tick();
      const cancelled = vi.fn();
      get.mockImplementation(() => new Observable(() => cancelled));
      params.next(convertToParamMap({ id: 'record-2' }));
      TestBed.tick();
      expect(screen.readDetail()).toBeUndefined();
      expect(screen.loading()).toBe(true);
      get.mockImplementation(() => throwError(() => new Error('Detail unavailable')));
      screen.refresh();
      TestBed.tick();
      expect(cancelled).toHaveBeenCalledOnce();
      expect(screen.error()).toBe('Detail unavailable');
      expect(screen.loading()).toBe(false);
      get.mockImplementation((path: string) => of(response(path)));
      screen.refresh();
      TestBed.tick();
      expect(screen.readDetail()?.id).toBe('record-2');
      expect(screen.error()).toBe('');
    },
  );

  it.each(documentPages)(
    'keeps $resource documents lazy and cached, and resets them on sort, save and route changes',
    ({ resource, scope, create }) => {
      const screen = TestBed.runInInjectionContext(() => create());
      TestBed.tick();
      expect(get).toHaveBeenCalledExactlyOnceWith(resource + '/record-1');
      screen.selectedTab.set('Documents');
      TestBed.tick();
      expect(get).toHaveBeenLastCalledWith(
        'documents',
        expect.objectContaining({ [scope]: 'record-1', page: 1 }),
      );
      expect(screen.documents()).toEqual(page.data);
      screen.documentsPageChanges.next(2);
      expect(get).toHaveBeenLastCalledWith('documents', expect.objectContaining({ page: 2 }));
      screen.selectedTab.set('Overview');
      TestBed.tick();
      const cached = screen.documentsState()?.value;
      expect(cached).toBe(page);
      get.mockClear();
      screen.selectedTab.set('Documents');
      TestBed.tick();
      expect(get).not.toHaveBeenCalled();
      expect(screen.documentsState()?.value).toBe(cached);
      screen.documentsSort.set({ sortBy: 'fileName', sortOrder: 'asc' });
      TestBed.tick();
      expect(get).toHaveBeenLastCalledWith(
        'documents',
        expect.objectContaining({ page: 1, sortBy: 'fileName', sortOrder: 'asc' }),
      );
      get.mockClear();
      saved.next();
      TestBed.tick();
      expect(get.mock.calls.filter(([path]) => path === resource + '/record-1')).toHaveLength(1);
      expect(get.mock.calls.filter(([path]) => path === 'documents')).toHaveLength(1);
      screen.selectedTab.set('Overview');
      TestBed.tick();
      params.next(convertToParamMap({ id: 'record-2' }));
      TestBed.tick();
      expect(screen.documentsState()).toBeUndefined();
      get.mockClear();
      screen.selectedTab.set('Documents');
      TestBed.tick();
      expect(get).toHaveBeenCalledExactlyOnceWith(
        'documents',
        expect.objectContaining({ [scope]: 'record-2', page: 1 }),
      );
      company.set({ id: 'company-2' });
      TestBed.tick();
      expect(get.mock.calls.filter(([path]) => path === 'documents')).toHaveLength(2);
    },
  );

  it.each([
    {
      resource: 'drivers',
      scope: 'driverId',
      create: () => new DriverDetail(),
      tabs: [
        ['Trips', 'trips', 'trips'],
        ['Loads', 'loads', 'loads'],
        ['Expenses', 'expenses', 'expenses'],
        ['Pay & Settlements', 'settlements', 'settlements'],
      ],
    },
    {
      resource: 'trucks',
      scope: 'truckId',
      create: () => new TruckDetail(),
      tabs: [
        ['Trips', 'trips', 'trips'],
        ['Loads', 'loads', 'loads'],
        ['Expenses', 'expenses', 'expenses'],
        ['Fuel', 'fuel', 'fuel'],
        ['Maintenance', 'maintenance', 'maintenance'],
      ],
    },
    {
      resource: 'trailers',
      scope: 'trailerId',
      create: () => new TrailerDetail(),
      tabs: [
        ['Trips', 'trips', 'trips'],
        ['Loads', 'loads', 'loads'],
        ['Expenses', 'expenses', 'expenses'],
        ['Maintenance', 'maintenance', 'maintenance'],
      ],
    },
    {
      resource: 'trips',
      scope: 'tripId',
      create: () => new TripDetail(),
      tabs: [
        ['Loads', 'loads', 'loads'],
        ['Expenses', 'expenses', 'expenses'],
        ['Fuel', 'fuel', 'fuels'],
      ],
    },
    {
      resource: 'vendors',
      scope: 'vendorId',
      create: () => new VendorDetail(),
      tabs: [
        ['Expenses', 'expenses', 'expenses'],
        ['Fuel Transactions', 'fuel', 'fuel'],
        ['Maintenance', 'maintenance', 'maintenance'],
      ],
    },
    {
      resource: 'customers',
      scope: 'customerId',
      create: () => new CustomerDetail(),
      tabs: [
        ['Loads', 'loads', 'loads'],
        ['Invoices', 'invoices', 'invoices'],
        ['Payments', 'payments', 'payments'],
      ],
    },
    {
      resource: 'loads',
      scope: 'loadId',
      create: () => new LoadDetail(),
      tabs: [['Invoices', 'invoices', 'invoices']],
    },
    {
      resource: 'invoices',
      scope: 'invoiceId',
      create: () => new InvoiceDetail(),
      tabs: [['Payments', 'payments', 'payments']],
    },
  ])(
    'renders backend-scoped $resource tab rows and changes scope with the route',
    ({ scope, create, tabs }) => {
      const screen = TestBed.runInInjectionContext(() => create());
      TestBed.tick();
      for (const recordId of ['record-1', 'record-2']) {
        params.next(convertToParamMap({ id: recordId }));
        TestBed.tick();
        for (const [tab, endpoint, property] of tabs) {
          screen.selectedTab.set(tab);
          TestBed.tick();
          expect(get).toHaveBeenCalledWith(
            endpoint,
            expect.objectContaining({ [scope]: recordId, page: 1 }),
          );
          // The backend owns membership; rows need not repeat the parent's foreign key.
          const rows = (screen as unknown as Record<string, () => { id: string }[]>)[property]();
          expect(rows.map((row) => row.id)).toEqual(['related-1']);
        }
      }
    },
  );

  it('shares the driver trip page between Trips and Activity, and preserves per-diem queries', () => {
    const screen = TestBed.runInInjectionContext(() => new DriverDetail());
    TestBed.tick();
    get.mockClear();
    screen.selectedTab.set('Activity');
    TestBed.tick();
    expect(get).toHaveBeenCalledExactlyOnceWith(
      'trips',
      expect.objectContaining({ driverId: 'record-1' }),
    );
    screen.selectedTab.set('Trips');
    TestBed.tick();
    expect(get).toHaveBeenCalledTimes(1);
    screen.selectedTab.set('Per Diems');
    TestBed.tick();
    screen.perDiemsSort.set({ sortBy: 'date', sortOrder: 'asc' });
    TestBed.tick();
    screen.perDiemsPageChanges.next(3);
    expect(get).toHaveBeenLastCalledWith(
      'per-diems',
      expect.objectContaining({ driverId: 'record-1', page: 3, sortBy: 'date', sortOrder: 'asc' }),
    );
  });

  it('selects invoice documents by load and keeps payment paging scoped to the invoice', () => {
    const screen = TestBed.runInInjectionContext(() => new InvoiceDetail());
    TestBed.tick();
    screen.selectedTab.set('Documents');
    TestBed.tick();
    expect(get).toHaveBeenLastCalledWith(
      'documents',
      expect.objectContaining({ loadId: 'load-1' }),
    );
    screen.documentsPageChanges.next(2);
    screen.documentLoad.set('load-2');
    TestBed.tick();
    expect(get).toHaveBeenLastCalledWith(
      'documents',
      expect.objectContaining({ loadId: 'load-2', page: 1 }),
    );
    screen.selectedTab.set('Payments');
    TestBed.tick();
    screen.paymentsPageChanges.next(2);
    expect(get).toHaveBeenLastCalledWith(
      'payments',
      expect.objectContaining({ invoiceId: 'record-1', page: 2 }),
    );
  });

  it.each([
    { resource: 'customers', create: () => new CustomerDetail() },
    { resource: 'vendors', create: () => new VendorDetail() },
  ])('keeps the $resource notes synchronized with the loaded record', ({ create }) => {
    const screen = TestBed.runInInjectionContext(() => create());
    TestBed.tick();
    expect(screen.notes).toBe('Saved notes');
    get.mockReturnValue(of({ data: { id: 'record-2', notes: 'Other notes' } }));
    params.next(convertToParamMap({ id: 'record-2' }));
    TestBed.tick();
    expect(screen.notes).toBe('Other notes');
  });

  it('does not request a detail or related tab without a record ID', () => {
    params.next(convertToParamMap({}));
    const screen = TestBed.runInInjectionContext(() => new TripDetail());
    screen.selectedTab.set('Documents');
    TestBed.tick();
    expect(get).not.toHaveBeenCalled();
    expect(screen.readDetail()).toBeUndefined();
    expect(screen.documentsState()).toBeUndefined();
  });
});
