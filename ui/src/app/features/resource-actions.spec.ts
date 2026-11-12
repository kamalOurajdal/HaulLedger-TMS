import { provideFormDialog } from '../testing/form-dialog';
import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, Subject, throwError } from 'rxjs';
import { AuthStore } from '../core/auth/auth-store';
import { ActionsService } from '../core/services/actions.service';
import { ApiClient } from '../data-access/http/api-client';
import { CustomersActions } from './customers/customers-actions';
import { DocumentsActions } from './documents/documents-actions';
import { DriversActions } from './drivers/drivers-actions';
import { ExpenseCategoriesActions } from './expense-categories/expense-categories-actions';
import { ExpensesActions } from './expenses/expenses-actions';
import { FuelActions } from './fuel/fuel-actions';
import { InboxActions } from './inbox/inbox-actions';
import { InvoicesActions } from './invoices/invoices-actions';
import { LoadsActions } from './loads/loads-actions';
import { MaintenanceActions } from './maintenance/maintenance-actions';
import { MaintenanceSchedulesActions } from './maintenance/maintenance-schedules-actions';
import { PaymentsActions } from './payments/payments-actions';
import { PerDiemsActions } from './per-diems/per-diems-actions';
import { SettlementsActions } from './settlements/settlements-actions';
import { TrailersActions } from './trailers/trailers-actions';
import { TripCancelDialog } from './trips/trip-cancel-dialog';
import { tripCancellationValidation } from './trips/trip-cancellation';
import { TripsActions } from './trips/trips-actions';
import { Trip } from './trips/trips.models';
import { TrucksActions } from './trucks/trucks-actions';
import { VendorsActions } from './vendors/vendors-actions';

@Component({
  template: '',
  providers: [...provideFormDialog(true), TripsActions, MaintenanceActions],
})
class ActionHost {
  trips = inject(TripsActions);
  maintenance = inject(MaintenanceActions);
}

describe('explicit resource actions', () => {
  const company = signal({ id: 'company-1' }),
    user = signal({ role: 'OWNER' });
  let api: {
    get: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    patch: ReturnType<typeof vi.fn>;
  };
  let confirmations: { confirm: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> };
  let messages: { add: ReturnType<typeof vi.fn> };
  const row = {
    id: 'record-1',
    status: 'PLANNED',
    tripNumber: 'T-1',
    startOdometer: null,
    startedAt: null,
    tripLoad_trip: [],
    _count: {},
  };
  beforeEach(() => {
    company.set({ id: 'company-1' });
    user.set({ role: 'OWNER' });
    api = {
      get: vi.fn(() => of({ data: row })),
      post: vi.fn(() => of({})),
      delete: vi.fn(() => of({})),
      patch: vi.fn(() => of({})),
    };
    confirmations = { confirm: vi.fn(), close: vi.fn() };
    messages = { add: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        ...provideFormDialog(true),
        InvoicesActions,
        SettlementsActions,
        PerDiemsActions,
        ExpensesActions,
        FuelActions,
        PaymentsActions,
        LoadsActions,
        TripsActions,
        CustomersActions,
        VendorsActions,
        DriversActions,
        TrucksActions,
        TrailersActions,
        DocumentsActions,
        InboxActions,
        ExpenseCategoriesActions,
        MaintenanceSchedulesActions,
        MaintenanceActions,
        provideRouter([]),
        { provide: ApiClient, useValue: api },
        {
          provide: AuthStore,
          useValue: { company, user, hasAccess: AuthStore.prototype.hasAccess },
        },
        { provide: ConfirmationService, useValue: confirmations },
        { provide: MessageService, useValue: messages },
      ],
    });
    TestBed.inject(ActionsService);
    TestBed.tick();
  });
  const accept = () => confirmations.confirm.mock.calls.at(-1)![0].accept();
  it.each([
    { path: 'invoices', token: InvoicesActions, method: 'deleteInvoice', label: 'invoice' },
    {
      path: 'settlements',
      token: SettlementsActions,
      method: 'deleteSettlement',
      label: 'settlement',
    },
    { path: 'per-diems', token: PerDiemsActions, method: 'deletePerDiem', label: 'per diem' },
    { path: 'expenses', token: ExpensesActions, method: 'deleteExpense', label: 'expense' },
    { path: 'fuel', token: FuelActions, method: 'deleteFuel', label: 'fuel purchase' },
    { path: 'payments', token: PaymentsActions, method: 'deletePayment', label: 'payment' },
    { path: 'loads', token: LoadsActions, method: 'deleteLoad', label: 'load' },
    { path: 'trips', token: TripsActions, method: 'deleteTrip', label: 'trip' },
    { path: 'customers', token: CustomersActions, method: 'deleteCustomer', label: 'customer' },
    { path: 'vendors', token: VendorsActions, method: 'deleteVendor', label: 'vendor' },
    { path: 'drivers', token: DriversActions, method: 'deleteDriver', label: 'driver' },
    { path: 'trucks', token: TrucksActions, method: 'deleteTruck', label: 'truck' },
    { path: 'trailers', token: TrailersActions, method: 'deleteTrailer', label: 'trailer' },
    { path: 'documents', token: DocumentsActions, method: 'deleteDocument', label: 'document' },
    { path: 'inbox', token: InboxActions, method: 'deleteInboxItem', label: 'inbox item' },
    {
      path: 'expense-categories',
      token: ExpenseCategoriesActions,
      method: 'deleteCategory',
      label: 'expense category',
    },
    {
      path: 'maintenance-schedules',
      token: MaintenanceSchedulesActions,
      method: 'deleteSchedule',
      label: 'maintenance schedule',
    },
  ])(
    'confirms $path deletion, uses its endpoint and returns from its detail page',
    async ({ path, token, method, label }) => {
      const actions: any = TestBed.inject(token as any);
      const router = TestBed.inject(Router);
      vi.spyOn(router, 'url', 'get').mockReturnValue(`/${path}/record-1?tab=overview`);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const saved = vi.fn();
      TestBed.inject(ActionsService).saved.subscribe(saved);
      actions[method](row);
      expect(api.delete).not.toHaveBeenCalled();
      expect(confirmations.confirm.mock.calls[0][0]).toMatchObject({
        header: `Delete ${label}?`,
        effects: expect.any(Array),
        warning: 'This cannot be undone.',
      });
      await accept();
      expect(api.delete).toHaveBeenCalledExactlyOnceWith(`${path}/record-1`);
      expect(saved).toHaveBeenCalledOnce();
      expect(navigate).toHaveBeenCalledWith(['/', path]);
    },
  );
  it('preserves invoice, settlement, per diem, payment and fuel consequences', () => {
    TestBed.inject(InvoicesActions).deleteInvoice(row as never);
    expect(confirmations.confirm.mock.calls.at(-1)![0].effects.join(' ')).toContain(
      'All payment records',
    );
    TestBed.inject(SettlementsActions).deleteSettlement(row as never);
    expect(confirmations.confirm.mock.calls.at(-1)![0].effects.join(' ')).toContain(
      'return to Approved',
    );
    TestBed.inject(PerDiemsActions).deletePerDiem(row as never);
    expect(confirmations.confirm.mock.calls.at(-1)![0].effects.join(' ')).toContain('net pay');
    TestBed.inject(PaymentsActions).deletePayment(row as never);
    expect(confirmations.confirm.mock.calls.at(-1)![0].effects.join(' ')).toContain(
      'linked load statuses',
    );
    TestBed.inject(FuelActions).deleteFuel(row as never);
    expect(confirmations.confirm.mock.calls.at(-1)![0].effects.join(' ')).toContain(
      'linked expense',
    );
  });
  it.each([false, true])(
    'shows linked fuel consequences only when active fuel exists (%s)',
    (linked) => {
      TestBed.inject(ExpensesActions).deleteExpense({
        ...row,
        fuelTransaction_expense: linked ? [{ deletedAt: null }] : [],
      } as never);
      expect(confirmations.confirm.mock.calls[0][0].effects.join(' ').includes('linked fuel')).toBe(
        linked,
      );
    },
  );
  it.each([
    [DocumentsActions, 'archiveDocument', 'documents/record-1/archive'],
    [InboxActions, 'archiveInboxItem', 'inbox/record-1/archive'],
    [InboxActions, 'dismissInboxItem', 'inbox/record-1/dismiss'],
    [DriversActions, 'activateDriver', 'drivers/record-1/activate'],
    [DriversActions, 'deactivateDriver', 'drivers/record-1/deactivate'],
    [LoadsActions, 'cancelLoad', 'loads/record-1/cancel'],
  ] as const)('confirms %s %s before posting', async (token, method, path) => {
    const actions: any = TestBed.inject(token as any);
    actions[method](row);
    expect(api.post).not.toHaveBeenCalled();
    await accept();
    expect(api.post).toHaveBeenCalledExactlyOnceWith(path, {});
  });
  it('enforces direct entry permissions and rechecks them when accepting', async () => {
    const actions = TestBed.inject(InvoicesActions);
    user.set({ role: 'DISPATCHER' });
    actions.deleteInvoice(row as never);
    expect(confirmations.confirm).not.toHaveBeenCalled();
    user.set({ role: 'OWNER' });
    actions.deleteInvoice(row as never);
    user.set({ role: 'DISPATCHER' });
    await accept();
    expect(api.delete).not.toHaveBeenCalled();
    expect(
      actions.invoicesTableActions.find((action) => action.tooltip === 'Delete')!.allowedRoles,
    ).toEqual(['OWNER', 'ADMIN', 'ACCOUNTANT']);
  });
  it('does not navigate or refresh after a failure, or navigate away from another detail', async () => {
    const actions = TestBed.inject(InvoicesActions),
      router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true),
      saved = vi.fn();
    TestBed.inject(ActionsService).saved.subscribe(saved);
    api.delete.mockReturnValueOnce(throwError(() => new Error('Blocked')));
    actions.deleteInvoice(row as never);
    await accept();
    expect(saved).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    actions.deleteInvoice(row as never);
    await accept();
    expect(saved).toHaveBeenCalledOnce();
    expect(navigate).not.toHaveBeenCalled();
  });
  it('confirms an unstarted trip without requesting a cancellation reason', async () => {
    await TestBed.inject(TripsActions).cancelTrip(row as never);
    expect(api.post).not.toHaveBeenCalled();
    expect(confirmations.confirm.mock.calls[0][0].effects.join(' ')).toContain(
      'uncompleted load(s)',
    );
    await accept();
    expect(api.post).toHaveBeenCalledExactlyOnceWith('trips/record-1/cancel', {});
  });
  it('requires end inputs for a started trip and retains blocking feedback for retry', async () => {
    const trip = {
      ...row,
      status: 'IN_PROGRESS',
      startDate: '2026-11-11T08:00:00Z',
      startOdometer: '100',
    };
    api.get.mockReturnValue(of({ data: trip }));
    const actions = TestBed.inject(TripsActions);
    TestBed.tick();
    await actions.cancelTrip(trip as never);
    expect(confirmations.confirm).not.toHaveBeenCalled();
    const dialog = TestBed.runInInjectionContext(() => new TripCancelDialog());
    TestBed.tick();
    expect(dialog.validation()).not.toBe('');
    dialog.submit();
    expect(api.post).not.toHaveBeenCalled();
    dialog.endDate.set('2026-11-11T12:00');
    dialog.endOdometer.set(150);
    expect(dialog.miles()).toBe(50);
    expect(dialog.validation()).toBe('');
    const reasons = [{ message: 'Odometer conflict', href: '/trucks/1', code: 'CONFLICT' }];
    api.post.mockReturnValueOnce(
      throwError(() => Object.assign(new Error('Blocked'), { reasons })),
    );
    await dialog.submit();
    expect(actions.cancellation()).not.toBeNull();
    expect(actions.cancellationError()?.reasons).toEqual(reasons);
    await dialog.submit();
    expect(actions.cancellation()).toBeNull();
    expect(api.post).toHaveBeenLastCalledWith('trips/record-1/cancel', {
      endDate: new Date('2026-11-11T12:00').toISOString(),
      endOdometer: '150',
    });
    expect(
      tripCancellationValidation(trip as unknown as Trip, '2026-11-11T12:00:00Z', 99),
    ).toContain('at least');
    expect(
      tripCancellationValidation(trip as unknown as Trip, '2026-11-10T12:00:00Z', 150),
    ).toContain('on or after');
  });
  it('fetches maintenance expenses before preview and leaves the preview open on a blocked deletion', async () => {
    const record = {
      ...row,
      cost: '150.00',
      expenses: [
        { id: 'e1', amount: '100' },
        { id: 'e2', amount: '50' },
      ],
    };
    api.get.mockReturnValue(of({ data: record }));
    const actions = TestBed.inject(MaintenanceActions);
    await actions.deleteMaintenance(record as never);
    expect(actions.deletion()).toEqual(record);
    expect(api.delete).not.toHaveBeenCalled();
    api.delete.mockReturnValueOnce(
      throwError(() =>
        Object.assign(new Error('Settlement protected'), {
          reasons: [{ message: 'Paid', href: '/settlements/1' }],
        }),
      ),
    );
    await actions.submitDeletion();
    expect(actions.deletionError()?.reasons[0].href).toBe('/settlements/1');
    expect(actions.deletion()).not.toBeNull();
    await actions.submitDeletion();
    expect(actions.deletion()).toBeNull();
  });
  it('does not show a fetched preview after the company changes', async () => {
    const response = new Subject<unknown>();
    api.get.mockReturnValue(response);
    const actions = TestBed.inject(MaintenanceActions),
      pending = actions.deleteMaintenance(row as never);
    company.set({ id: 'company-2' });
    response.next({ data: { ...row, expenses: [] } });
    response.complete();
    await pending;
    expect(actions.deletion()).toBeNull();
  });
  it('isolates dialog state for multiple consuming views and clears it on company changes', async () => {
    const first = TestBed.createComponent(ActionHost),
      second = TestBed.createComponent(ActionHost);
    first.detectChanges();
    second.detectChanges();
    first.componentInstance.trips.cancellation.set(row as never);
    first.componentInstance.maintenance.deletion.set({ ...row, expenses: [] } as never);
    expect(second.componentInstance.trips.cancellation()).toBeNull();
    expect(second.componentInstance.maintenance.deletion()).toBeNull();
    company.set({ id: 'company-2' });
    TestBed.tick();
    expect(first.componentInstance.trips.cancellation()).toBeNull();
    expect(first.componentInstance.maintenance.deletion()).toBeNull();
  });
  it('does not navigate or refresh when deletion completes for a previous company', async () => {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/invoices/record-1');
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const response = new Subject<unknown>(),
      saved = vi.fn();
    api.delete.mockReturnValue(response);
    TestBed.inject(ActionsService).saved.subscribe(saved);
    TestBed.inject(InvoicesActions).deleteInvoice(row as never);
    const pending = accept();
    company.set({ id: 'company-2' });
    response.next({});
    response.complete();
    await pending;
    expect(saved).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(messages.add).not.toHaveBeenCalled();
  });
});
