import { MockInstance } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, Subject, throwError } from 'rxjs';
import { ApiClient } from '../../data-access/http/api-client';
import { LifecycleAction } from '../../domain/models/lifecycle';
import { LoadAction, loadActionDefinitions } from '../../features/loads/load-actions';
import { LoadStatus } from '../../features/loads/loads.models';
import { TripAction } from '../../features/trips/trip-actions';
import { TripExecutionMode, TripLoadStatus, TripStatus } from '../../features/trips/trips.models';
import { actionLink, actionLoad, actionTrip } from '../../testing/action-records';
import { AuthStore } from '../auth/auth-store';
import { AppRessource } from '../config/domain-options';
import { ActionsService } from './actions.service';
import { LifecycleActionsService } from './lifecycle-actions.service';
import { ResourceActionsService } from './resource-actions.service';

describe('resource action execution', () => {
  const company = signal({ id: 'company-1' });
  const user = signal({ role: 'OWNER' });
  let service: ResourceActionsService;
  let actions: ActionsService;
  let lifecycle: LifecycleActionsService;
  let confirmation: MockInstance<ConfirmationService['confirm']>;
  let notify: MockInstance<ActionsService['notify']>;
  let api: {
    get: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    patch: ReturnType<typeof vi.fn>;
  };
  const inTransit = () =>
    actionLoad({
      status: LoadStatus.IN_TRANSIT,
      assignment: actionLink({
        status: TripLoadStatus.IN_PROGRESS,
        trip: actionTrip({ status: TripStatus.IN_PROGRESS }),
      }),
    });
  beforeEach(() => {
    company.set({ id: 'company-1' });
    user.set({ role: 'OWNER' });
    api = {
      get: vi.fn(() => of({ data: actionTrip() })),
      post: vi.fn(() => of({})),
      delete: vi.fn(() => of({})),
      patch: vi.fn(() => of({})),
    };
    TestBed.configureTestingModule({
      providers: [
        ConfirmationService,
        MessageService,
        { provide: ApiClient, useValue: api },
        { provide: AuthStore, useValue: { company, user } },
        { provide: Router, useValue: { navigate: vi.fn(), url: '/loads' } },
      ],
    });
    service = TestBed.inject(ResourceActionsService);
    actions = TestBed.inject(ActionsService);
    lifecycle = TestBed.inject(LifecycleActionsService);
    confirmation = vi.spyOn(TestBed.inject(ConfirmationService), 'confirm');
    notify = vi.spyOn(actions, 'notify');
    TestBed.tick();
  });
  const accept = async () => {
    await confirmation.mock.calls.at(-1)?.[0].accept?.();
  };

  it('edits, approves and deletes per diems through shared actions', async () => {
    const row = { id: 'per-diem-1', status: 'SUGGESTED', date: '2026-10-20' };
    const items = service.menuItems('per-diems', row);
    expect(items.map((item) => item.label)).toEqual(['Edit', 'Approve', 'Delete']);
    items.find((item) => item.label === 'Edit')?.command?.({});
    expect(actions.title()).toBe('Edit Per Diem');
    expect(actions.context).toBe(row.id);
    const saved = vi.fn();
    actions.saved.subscribe(saved);
    items.find((item) => item.label === 'Approve')?.command?.({});
    expect(api.post).not.toHaveBeenCalled();
    await accept();
    expect(api.post).toHaveBeenCalledWith('per-diems/approve', { ids: [row.id] });
    expect(saved).toHaveBeenCalledOnce();
    items.find((item) => item.label === 'Delete')?.command?.({});
    expect(lifecycle.selection()).toMatchObject({
      resource: AppRessource.PER_DIEMS,
      record: row,
      action: LifecycleAction.DELETE,
    });
  });
  it('limits per diem edits and approval by status, reservation and role', () => {
    const row = { id: 'per-diem-1', status: 'SUGGESTED', date: '2026-10-20' };
    const labels = (record: typeof row & { settlementId?: string }) =>
      service.menuItems('per-diems', record).map((item) => item.label);
    expect(labels({ ...row, status: 'APPROVED' })).toEqual(['Delete']);
    expect(labels({ ...row, status: 'SETTLED' })).toEqual(['Delete']);
    expect(labels({ ...row, settlementId: 'settlement-1' })).toEqual(['Delete']);
    const approve = service.menuItems('per-diems', row).find((item) => item.label === 'Approve');
    user.set({ role: 'DISPATCHER' });
    expect(labels(row)).toEqual([]);
    approve?.command?.({});
    expect(confirmation).not.toHaveBeenCalled();
  });

  it('hides unregistered handlers and passes the original record to the registered command', () => {
    const load = actionLoad();
    const edit = vi.fn();
    const items = lifecycle.actionMenuItems(load, loadActionDefinitions, {
      [LoadAction.EDIT]: edit,
    });
    expect(items.map((item) => item.id)).toEqual([LoadAction.EDIT]);
    items[0].command?.({});
    expect(edit).toHaveBeenCalledExactlyOnceWith(load);
  });
  it('honors custom authorization and disabled policies even when commands are called directly', () => {
    const handler = vi.fn();
    const load = actionLoad();
    const definition = {
      id: LoadAction.EDIT,
      label: 'Edit',
      icon: 'pi pi-pencil',
      disabled: () => true,
    };
    const items = lifecycle.actionMenuItems(load, [definition], { [LoadAction.EDIT]: handler });
    expect(items[0].disabled).toBe(true);
    items[0].command?.({});
    expect(handler).not.toHaveBeenCalled();
    expect(
      lifecycle.actionMenuItems(load, [{ ...definition, authorized: () => false }], {
        [LoadAction.EDIT]: handler,
      }),
    ).toEqual([]);
  });
  it('enforces permissions and rechecks them for a previously opened menu', () => {
    const items = service.loadMenuItems(actionLoad());
    const open = vi.spyOn(actions, 'open');
    user.set({ role: 'VIEWER' });
    items.find((item) => item.id === LoadAction.EDIT)?.command?.({});
    expect(open).not.toHaveBeenCalled();
    expect(service.loadMenuItems(actionLoad()).map((item) => item.id)).toEqual([LoadAction.VIEW]);
    user.set({ role: 'ACCOUNTANT' });
    const accountant = service.loadMenuItems(
      actionLoad({ status: LoadStatus.DELIVERED, canInvoice: true }),
    );
    expect(accountant.some((item) => item.id === LoadAction.CREATE_INVOICE)).toBe(true);
    expect(accountant.some((item) => item.id === LoadAction.DUPLICATE)).toBe(false);
  });
  it('confirms delivery, uses the existing command endpoint, notifies and refreshes once', async () => {
    const saved = vi.fn();
    actions.saved.subscribe(saved);
    service
      .loadMenuItems(inTransit())
      .find((item) => item.id === LoadAction.MARK_DELIVERED)
      ?.command?.({});
    expect(confirmation).toHaveBeenCalledOnce();
    expect(api.post).not.toHaveBeenCalled();
    await accept();
    expect(api.post).toHaveBeenCalledExactlyOnceWith('trips/trip-1/loads/load-1/deliver', {});
    expect(saved).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith('Load marked delivered.');
  });
  it('removes only the selected load and trip after confirmation', async () => {
    const row = actionLoad({
      id: 'load-2',
      assignment: actionLink({ tripId: 'trip-2', trip: actionTrip({ id: 'trip-2' }) }),
    });
    const items = service.loadMenuItems(row);
    expect(items.find((item) => item.id === LoadAction.REMOVE_FROM_TRIP)?.styleClass).toContain(
      'danger',
    );
    items.find((item) => item.id === LoadAction.REMOVE_FROM_TRIP)?.command?.({});
    expect(api.delete).not.toHaveBeenCalled();
    await accept();
    expect(api.delete).toHaveBeenCalledWith('trips/trip-2/loads/load-2');
  });
  it('prevents duplicate submissions and disables other actions during a request', async () => {
    const pending = new Subject<unknown>();
    api.post.mockReturnValue(pending);
    const load = inTransit();
    service.deliverLoad(load);
    const first = accept();
    await accept();
    service.deliverLoad(load);
    expect(api.post).toHaveBeenCalledOnce();
    expect(
      service
        .loadMenuItems(load)
        .filter((item) => item.id)
        .every((item) => item.disabled),
    ).toBe(true);
    pending.next({});
    pending.complete();
    await first;
    expect(actions.mutating()).toBe(false);
  });
  it('reports rejected commands without a false success or refresh and permits retry', async () => {
    api.delete.mockReturnValue(throwError(() => new Error('Trip already started')));
    const saved = vi.fn();
    actions.saved.subscribe(saved);
    service.removeLoad(actionLoad({ assignment: actionLink() }));
    await accept();
    expect(notify).toHaveBeenCalledWith('Trip already started', 'Could not save', 'error');
    expect(saved).not.toHaveBeenCalled();
    expect(actions.mutating()).toBe(false);
  });
  it('does not execute a pending confirmation after changing company', async () => {
    service.deliverLoad(inTransit());
    company.set({ id: 'company-2' });
    TestBed.tick();
    await accept();
    expect(api.post).not.toHaveBeenCalled();
  });
  it('carries customer and load IDs into the invoice editor', () => {
    const open = vi.spyOn(actions, 'open');
    service
      .loadMenuItems(actionLoad({ status: LoadStatus.DELIVERED, canInvoice: true }))
      .find((item) => item.id === LoadAction.CREATE_INVOICE)
      ?.command?.({});
    expect(open).toHaveBeenCalledWith('Create Invoice', 'load-1', {
      customerId: 'customer-1',
      loadId: 'load-1',
    });
  });
  it('uses the lifecycle cancellation dialog once and preserves its backend validation', async () => {
    const items = service.loadMenuItems(actionLoad());
    expect(items.filter((item) => item.label?.toLowerCase().includes('cancel'))).toHaveLength(1);
    items.find((item) => item.id === LoadAction.CANCEL)?.command?.({});
    expect(lifecycle.selection()?.action).toBe(LifecycleAction.CANCEL);
    expect(api.post).not.toHaveBeenCalled();
    await lifecycle.submit({ reason: 'Duplicate order' });
    expect(api.post).toHaveBeenCalledWith('loads/load-1/cancel', { reason: 'Duplicate order' });
  });
  it('refreshes trip data before opening execution and rejects a stale transition', async () => {
    service
      .tripMenuItems(actionTrip())
      .find((item) => item.id === TripAction.START)
      ?.command?.({});
    await Promise.resolve();
    expect(api.get).toHaveBeenCalledWith('trips/trip-1');
    expect(service.tripExecution()).toEqual({ trip: actionTrip(), mode: TripExecutionMode.START });
    await Promise.resolve();
    service.tripExecution.set(null);
    api.get.mockReturnValue(of({ data: actionTrip({ status: TripStatus.COMPLETED }) }));
    service
      .tripMenuItems(actionTrip())
      .find((item) => item.id === TripAction.START)
      ?.command?.({});
    await Promise.resolve();
    await Promise.resolve();
    expect(service.tripExecution()).toBeNull();
    expect(notify).toHaveBeenCalledWith(
      expect.stringContaining('no longer eligible'),
      'Could not save',
      'error',
    );
  });
  it('dispatches through the existing validated trip update and opens editing for asset changes', async () => {
    const open = vi.spyOn(actions, 'open');
    const items = service.tripMenuItems(actionTrip());
    items.find((item) => item.id === TripAction.ASSIGN_DRIVER)?.command?.({});
    expect(open).toHaveBeenCalledWith('Edit Trip', 'trip-1');
    items.find((item) => item.id === TripAction.DISPATCH)?.command?.({});
    expect(api.patch).not.toHaveBeenCalled();
    await accept();
    expect(api.patch).toHaveBeenCalledWith('trips/trip-1', { status: TripStatus.DISPATCHED });
  });
  it('selects removable trip loads without removing completed assignments', async () => {
    const link = actionLink();
    const trip = actionTrip({ tripLoad_trip: [link] });
    service
      .tripMenuItems(trip)
      .find((item) => item.id === TripAction.REMOVE_LOAD)
      ?.command?.({});
    expect(service.tripRemoval()).toBe(trip);
    service.removeTripLoad(trip, link);
    await accept();
    expect(api.delete).toHaveBeenCalledWith('trips/trip-1/loads/load-1');
    expect(service.tripRemoval()).toBeNull();
    api.delete.mockClear();
    service.removeTripLoad({ ...trip, status: TripStatus.COMPLETED }, link);
    expect(api.delete).not.toHaveBeenCalled();
  });
  it('handles missing IDs without producing commands', () => {
    expect(service.loadMenuItems(actionLoad({ id: '' }))).toEqual([]);
    expect(service.tripMenuItems(actionTrip({ id: '' }))).toEqual([]);
  });
  it.each([
    [AppRessource.TRUCKS, { status: 'AVAILABLE' }, 'Edit'],
    [AppRessource.TRAILERS, { status: 'AVAILABLE' }, 'Log maintenance'],
    [AppRessource.DRIVERS, { status: 'ACTIVE' }, 'Create settlement'],
    [AppRessource.CUSTOMERS, {}, 'Create invoice'],
    [AppRessource.VENDORS, {}, 'Add expense'],
    [AppRessource.INVOICES, { status: 'DRAFT' }, 'Mark sent'],
    [AppRessource.SETTLEMENTS, { status: 'APPROVED' }, 'Mark paid'],
    [AppRessource.DOCUMENTS, { status: 'UPLOADED' }, 'Mark verified'],
    [AppRessource.FUEL, { expenseId: 'expense-1' }, 'View expense'],
  ])('preserves existing %s resource workflows', (resource, fields, label) => {
    expect(
      service.menuItems(resource, { id: 'record-1', ...fields }).map((item) => item.label),
    ).toContain(label);
  });
});
