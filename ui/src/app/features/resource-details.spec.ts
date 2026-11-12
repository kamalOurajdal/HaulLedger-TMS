import { provideFormDialog } from '../testing/form-dialog';
import { LoadsActions } from './loads/loads-actions';
import { TripsActions } from './trips/trips-actions';
import { DriversActions } from './drivers/drivers-actions';
import { TrucksActions } from './trucks/trucks-actions';
import { TrailersActions } from './trailers/trailers-actions';
import { CustomersActions } from './customers/customers-actions';
import { VendorsActions } from './vendors/vendors-actions';
import { ExpensesActions } from './expenses/expenses-actions';
import { FuelActions } from './fuel/fuel-actions';
import { InvoicesActions } from './invoices/invoices-actions';
import { SettlementsActions } from './settlements/settlements-actions';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { BehaviorSubject, Observable, of, Subject, throwError } from 'rxjs';
import { AuthStore } from '../core/auth/auth-store';
import { ActionsService } from '../core/services/actions.service';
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
    get = vi.fn((path: string) => of(response(path)));
    TestBed.configureTestingModule({
      providers: [
        ...provideFormDialog(false),
        LoadsActions,
        TripsActions,
        DriversActions,
        TrucksActions,
        TrailersActions,
        CustomersActions,
        VendorsActions,
        ExpensesActions,
        FuelActions,
        InvoicesActions,
        SettlementsActions,

        { provide: AuthStore, useValue: { company, user: signal({ role: 'OWNER' }) } },
        { provide: ActionsService, useValue: { saved } },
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

  it.each(details)('loads and refreshes only the $resource detail', ({ resource, create }) => {
    const screen = TestBed.runInInjectionContext(() => create());
    TestBed.tick();
    expect(get).toHaveBeenCalledExactlyOnceWith(resource + '/record-1');
    expect(screen.readDetail()?.id).toBe('record-1');
    expect(screen.loading()).toBe(false);
    expect(screen.error()).toBe('');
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
  });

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
  });
});
