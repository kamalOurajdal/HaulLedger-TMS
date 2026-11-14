import { signal, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { AuthStore } from '../core/auth/auth-store';
import { ActionsService } from '../core/services/actions.service';
import { ApiClient } from '../data-access/http/api-client';
import { ResourceTableBase } from '../shared/components/base/resource-table.base';
import { provideFormDialog } from '../testing/form-dialog';
import { CustomersTable } from './customers/customers-table';
import { DocumentsTable } from './documents/documents-table';
import { DriversTable } from './drivers/drivers-table';
import { ExpensesTable } from './expenses/expenses-table';
import { FuelTable } from './fuel/fuel-table';
import { Inbox } from './inbox/inbox';
import { InboxActions } from './inbox/inbox-actions';
import { InvoicesTable } from './invoices/invoices-table';
import { Loads } from './loads/loads';
import { LoadsTable } from './loads/loads-table';
import { MaintenanceSchedulesTable } from './maintenance/maintenance-schedules-table';
import { MaintenanceTable } from './maintenance/maintenance-table';
import { PaymentsTable } from './payments/payments-table';
import { PerDiemsTable } from './per-diems/per-diems-table';
import { SettlementsTable } from './settlements/settlements-table';
import { Trailers } from './trailers/trailers';
import { TrailersActions } from './trailers/trailers-actions';
import { TripsTable } from './trips/trips-table';
import { Trucks } from './trucks/trucks';
import { TrucksActions } from './trucks/trucks-actions';
import { VendorsTable } from './vendors/vendors-table';

const emptyPage = {
  data: [],
  meta: { page: 1, pageSize: 10, total: 30, totalPages: 3 },
  summary: {},
};
const tables: { resource: string; component: Type<ResourceTableBase<any>> }[] = [
  { resource: 'loads', component: LoadsTable },
  { resource: 'expenses', component: ExpensesTable },
  { resource: 'trips', component: TripsTable },
  { resource: 'customers', component: CustomersTable },
  { resource: 'vendors', component: VendorsTable },
  { resource: 'drivers', component: DriversTable },
  { resource: 'fuel', component: FuelTable },
  { resource: 'documents', component: DocumentsTable },
  { resource: 'payments', component: PaymentsTable },
  { resource: 'settlements', component: SettlementsTable },
  { resource: 'maintenance', component: MaintenanceTable },
  { resource: 'maintenance-schedules', component: MaintenanceSchedulesTable },
  { resource: 'invoices', component: InvoicesTable },
  { resource: 'per-diems', component: PerDiemsTable },
];
describe('self-contained resource tables and page statistics', () => {
  let get: ReturnType<typeof vi.fn>;
  const company = signal({ id: 'company-1' });
  let saved: Subject<void>;
  beforeEach(() => {
    vi.useFakeTimers();
    company.set({ id: 'company-1' });
    saved = new Subject<void>();
    get = vi.fn((path: string) => of(path.endsWith('/stats') ? { total: 30 } : emptyPage));
    TestBed.configureTestingModule({
      providers: [
        ...provideFormDialog(false),
        InboxActions,
        TrucksActions,
        TrailersActions,

        provideRouter([]),
        { provide: ApiClient, useValue: { get } },
        { provide: AuthStore, useValue: { company } },
        { provide: ActionsService, useValue: { saved, notify: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: new BehaviorSubject(convertToParamMap({})),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    });
    for (const { component } of tables)
      TestBed.overrideComponent(component, { set: { template: '', imports: [] } });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });
  async function flush() {
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(350);
    TestBed.tick();
  }
  it.each(tables)(
    'owns one independent $resource request stream, including saves and tenant changes',
    async ({ resource, component }) => {
      const fixture = TestBed.createComponent(component);
      const table = fixture.componentInstance;
      await flush();
      expect(table.loading()).toBe(false);
      expect(table.error()).toBe('');
      expect(table.rows()).toEqual([]);
      expect(get).toHaveBeenCalledExactlyOnceWith(resource, expect.objectContaining({ page: 1 }));
      table.pageChanges.next({ page: 3, pageSize: 25 });
      table.search.set('test');
      await flush();
      expect(get).toHaveBeenLastCalledWith(
        resource,
        expect.objectContaining({ page: 1, search: 'test' }),
      );
      table.pageChanges.next({ page: 2, pageSize: 25 });
      get.mockClear();
      saved.next();
      TestBed.tick();
      expect(get).toHaveBeenCalledExactlyOnceWith(
        resource,
        expect.objectContaining({ page: 2, pageSize: 25, search: 'test' }),
      );
      get.mockClear();
      company.set({ id: 'company-2' });
      TestBed.tick();
      expect(get).toHaveBeenCalledExactlyOnceWith(resource, expect.objectContaining({ page: 1 }));
      fixture.destroy();
      get.mockClear();
      saved.next();
      TestBed.tick();
      expect(get).not.toHaveBeenCalled();
    },
  );
  it('keeps statistics on the page and does not refetch them for pagination or sorting', async () => {
    const parent = TestBed.runInInjectionContext(() => new Loads());
    const fixture = TestBed.createComponent(LoadsTable);
    const table = fixture.componentInstance;
    table.queryChange.subscribe((q) => parent.tableQuery.set(q));
    await flush();
    expect(get.mock.calls.map(([p]) => p).sort()).toEqual(['loads', 'loads/stats']);
    table.pageChanges.next({ page: 3, pageSize: 10 });
    table.resourceFilters.apply({ filters: [], sortBy: 'loadNumber', sortOrder: 'asc' });
    await flush();
    expect(get.mock.calls.filter(([p]) => p === 'loads/stats')).toHaveLength(1);
    table.search.set('Acme');
    await flush();
    expect(get.mock.calls.filter(([p]) => p === 'loads/stats')).toHaveLength(2);
    get.mockClear();
    saved.next();
    TestBed.tick();
    expect(get.mock.calls.map(([p]) => p).sort()).toEqual(['loads', 'loads/stats']);
  });
  it('reviews a URL-selected document only in the main list', () => {
    get.mockImplementation((path: string) =>
      of(
        path === 'documents/document-42'
          ? { data: { id: 'document-42', fileName: 'Receipt.pdf', type: 'OTHER' } }
          : emptyPage,
      ),
    );
    const fixture = TestBed.createComponent(DocumentsTable);
    fixture.componentRef.setInput('persistFilters', true);
    (TestBed.inject(ActivatedRoute).queryParamMap as BehaviorSubject<unknown>).next(
      convertToParamMap({ documentId: 'document-42' }),
    );
    TestBed.tick();
    expect(fixture.componentInstance.current?.id).toBe('document-42');
    expect(fixture.componentInstance.reviewOpen).toBe(true);
  });
  it('refreshes service history and schedules independently after a successful mutation', async () => {
    TestBed.createComponent(MaintenanceTable);
    const schedules = TestBed.createComponent(MaintenanceSchedulesTable).componentInstance;
    await flush();
    schedules.pageChanges.next({ page: 2, pageSize: 10 });
    get.mockClear();
    saved.next();
    TestBed.tick();
    expect(get.mock.calls.map(([p]) => p).sort()).toEqual(['maintenance', 'maintenance-schedules']);
    expect(get).toHaveBeenCalledWith('maintenance-schedules', expect.objectContaining({ page: 2 }));
  });
  it('retries failed list requests', () => {
    get.mockReturnValueOnce(throwError(() => new Error('Unavailable')));
    const table = TestBed.createComponent(LoadsTable).componentInstance;
    TestBed.tick();
    expect(table.error()).toBe('Unavailable');
    expect(table.loading()).toBe(false);
    table.refresh();
    TestBed.tick();
    expect(table.error()).toBe('');
    expect(table.meta()).toEqual(emptyPage.meta);
  });
  it.each([
    { resource: 'trucks', create: () => new Trucks() },
    { resource: 'trailers', create: () => new Trailers() },
  ])(
    'retains specialized $resource fleet controls on the shared pipeline',
    async ({ resource, create }) => {
      const screen = TestBed.runInInjectionContext<Trucks | Trailers>(create);
      screen.status.set('ACTIVE_FLEET');
      await flush();
      expect(get).toHaveBeenCalledWith(
        resource,
        expect.objectContaining({ scope: 'active', status: undefined }),
      );
      screen.status.set('Out of service');
      await flush();
      expect(get).toHaveBeenCalledWith(
        resource,
        expect.objectContaining({ status: 'OUT_OF_SERVICE' }),
      );
    },
  );
  it('filters inbox tabs and archive state on the server with category totals', async () => {
    const screen = TestBed.runInInjectionContext(() => new Inbox());
    await flush();
    screen.showArchived.set(true);
    await flush();
    expect(get).toHaveBeenCalledWith(
      'inbox',
      expect.objectContaining({ scope: 'archived', tab: 'All' }),
    );
    expect(get).toHaveBeenCalledWith('inbox/stats', expect.objectContaining({ scope: 'archived' }));
    screen.category.set('Receipts');
    await flush();
    expect(get).toHaveBeenCalledWith(
      'inbox',
      expect.objectContaining({ tab: 'Receipts', page: 1 }),
    );
  });
});
