import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { BehaviorSubject, Observable, of, Subject } from 'rxjs';
import { AuthStore } from '../core/auth/auth-store';
import { ActionsService } from '../core/services/actions.service';
import { ApiClient } from '../data-access/http/api-client';
import { actionLoad, actionTrip } from '../testing/action-records';
import { provideFormDialog } from '../testing/form-dialog';
import { DocumentsTable } from './documents/documents-table';
import { DriverDetail } from './drivers/driver-detail/driver-detail';
import { ExpensesActions } from './expenses/expenses-actions';
import { ExpensesTable } from './expenses/expenses-table';
import { LoadsActions } from './loads/loads-actions';
import { LoadsTable } from './loads/loads-table';
import { LoadStatus } from './loads/loads.models';
import { PerDiemsTable } from './per-diems/per-diems-table';
import { SettlementsTable } from './settlements/settlements-table';
import { TripsActions } from './trips/trips-actions';
import { TripsTable } from './trips/trips-table';
import { TripStatus } from './trips/trips.models';

const relatedPage = (driverId: string) => ({
  data: [{ id: `${driverId}-row` }],
  meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
  summary: {},
});
describe('resource tables in driver detail', () => {
  let get: ReturnType<typeof vi.fn>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let saved: Subject<void>;
  const tables = [
    DocumentsTable,
    ExpensesTable,
    LoadsTable,
    PerDiemsTable,
    SettlementsTable,
    TripsTable,
  ];
  beforeEach(() => {
    vi.useFakeTimers();
    saved = new Subject<void>();
    params = new BehaviorSubject(convertToParamMap({ id: 'driver-1' }));
    get = vi.fn((path: string, query?: Record<string, unknown>) =>
      of(
        path.startsWith('drivers/')
          ? {
              data: {
                id: path.split('/')[1],
                firstName: 'John',
                lastName: 'Miller',
                status: 'ACTIVE',
                financials: {},
              },
            }
          : relatedPage(String(query?.['driverId'])),
      ),
    );
    TestBed.configureTestingModule({
      providers: [
        ...provideFormDialog(false),
        provideRouter([]),
        providePrimeNG({ unstyled: true }),
        { provide: ApiClient, useValue: { get } },
        {
          provide: AuthStore,
          useValue: {
            company: signal({ id: 'company-1' }),
            user: signal({ role: 'OWNER' }),
            hasAccess: () => true,
          },
        },
        {
          provide: ActionsService,
          useValue: { saved, actionBusy: () => false, canManage: () => true },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: params,
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: params.value, queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    });
    // Exercise the actual parent template and child request pipelines, without rendering PrimeNG tables.
    for (const component of tables)
      TestBed.overrideComponent(component, { set: { template: '', imports: [] } });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });
  it('does not initialize related tables until their real tabs are activated', () => {
    const fixture = TestBed.createComponent(DriverDetail);
    TestBed.tick();
    expect(get).toHaveBeenCalledExactlyOnceWith('drivers/driver-1');
    for (const [tab, endpoint] of [
      ['Trips', 'trips'],
      ['Loads', 'loads'],
      ['Expenses', 'expenses'],
      ['Documents', 'documents'],
      ['Pay & Settlements', 'settlements'],
      ['Per Diems', 'per-diems'],
    ]) {
      get.mockClear();
      fixture.componentInstance.selectedTab.set(tab);
      TestBed.tick();
      expect(get).toHaveBeenCalledExactlyOnceWith(
        endpoint,
        expect.objectContaining({ driverId: 'driver-1', page: 1 }),
      );
    }
  });
  it('scopes each driver, removes stale rows during navigation and refreshes once after mutations', () => {
    const fixture = TestBed.createComponent(DriverDetail);
    fixture.componentInstance.selectedTab.set('Expenses');
    TestBed.tick();
    const table = () =>
      fixture.debugElement.query(By.directive(ExpensesTable))?.componentInstance as
        ExpensesTable | undefined;
    expect(table()?.rows()).toEqual(relatedPage('driver-1').data);
    get.mockClear();
    saved.next();
    TestBed.tick();
    expect(get.mock.calls.filter(([p]) => p === 'expenses')).toHaveLength(1);
    const original = get.getMockImplementation() as (
      path: string,
      query?: Record<string, unknown>,
    ) => Observable<unknown>;
    const pending = new Subject<unknown>();
    get.mockImplementation((path: string, query?: Record<string, unknown>) =>
      path === 'drivers/driver-2' ? pending : original(path, query),
    );
    params.next(convertToParamMap({ id: 'driver-2' }));
    TestBed.tick();
    expect(table()).toBeUndefined();
    pending.next({
      data: {
        id: 'driver-2',
        firstName: 'Jane',
        lastName: 'Doe',
        status: 'ACTIVE',
        financials: {},
      },
    });
    TestBed.tick();
    expect(get).toHaveBeenLastCalledWith(
      'expenses',
      expect.objectContaining({ driverId: 'driver-2', page: 1 }),
    );
    expect(table()?.rows()).toEqual(relatedPage('driver-2').data);
    expect(
      table()
        ?.displayColumns()
        .some((c) => c.field === 'adjustment'),
    ).toBe(true);
  });
});

describe('canonical resource actions', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        ...provideFormDialog(false),
        ExpensesActions,
        LoadsActions,
        TripsActions,
        provideRouter([]),
        {
          provide: ActionsService,
          useValue: { actionBusy: () => false, saved: new Subject<void>() },
        },
        { provide: ApiClient, useValue: {} },
        { provide: AuthStore, useValue: { company: signal({ id: 'company-1' }) } },
      ],
    }),
  );
  it('retains financial roles and maintenance-only expense editing', () => {
    const actions = TestBed.inject(ExpensesActions).expensesTableActions;
    expect(actions).toHaveLength(5);
    expect(actions.find((a) => a.tooltip === 'Delete')?.allowedRoles).toEqual([
      'OWNER',
      'ADMIN',
      'ACCOUNTANT',
    ]);
    const edit = actions.find((a) => a.tooltip === 'Manage maintenance expenses')!;
    expect(edit.visible?.({ maintenanceRecordId: null } as never)).toBe(false);
    expect(edit.visible?.({ maintenanceRecordId: 'maintenance-1' } as never)).toBe(true);
  });
  it('keeps load business rules and all dispatch/financial actions', () => {
    const actions = TestBed.inject(LoadsActions).loadsTableActions;
    expect(actions).toHaveLength(8);
    const edit = actions.find((a) => a.tooltip === 'Edit load')!;
    expect(edit.visible?.(actionLoad({ status: LoadStatus.DELIVERED }))).toBe(false);
    expect(edit.visible?.(actionLoad({ status: LoadStatus.DRAFT }))).toBe(true);
    expect(actions.find((a) => a.tooltip === 'Create invoice')?.allowedRoles).toEqual([
      'OWNER',
      'ADMIN',
      'ACCOUNTANT',
    ]);
  });
  it('keeps trip assignment, load removal and execution controls', () => {
    const actions = TestBed.inject(TripsActions).tripsTableActions;
    expect(actions.map((a) => a.tooltip)).toEqual(
      expect.arrayContaining([
        'Assign driver',
        'Assign truck / trailer',
        'Remove load',
        'Start trip',
        'Complete trip',
        'Add fuel',
        'Add expense',
      ]),
    );
    expect(
      actions
        .find((a) => a.tooltip === 'Start trip')
        ?.visible?.(actionTrip({ status: TripStatus.COMPLETED })),
    ).toBe(false);
  });
});
