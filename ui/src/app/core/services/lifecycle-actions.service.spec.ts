import { AppRessource } from '../config/domain-options';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { LifecycleRepository } from '../../data-access/http/lifecycle.repository';
import {
  LifecycleAction,
  LifecycleRecord,
  lifecycleResources,
  lifecycleWireActions,
} from '../../domain/models/lifecycle';
import { AuthStore } from '../auth/auth-store';
import { ActionsService } from './actions.service';
import { LifecycleActionsService } from './lifecycle-actions.service';

describe('lifecycle actions', () => {
  const blocked = {
    code: 'DEPENDENCY',
    message: 'An active trip references this record.',
    href: '/trips/trip-1',
  };
  let service: LifecycleActionsService;
  let repository: { execute: ReturnType<typeof vi.fn>; get: ReturnType<typeof vi.fn> };
  let actions: {
    saved: Subject<void>;
    notify: ReturnType<typeof vi.fn>;
    mutating: ReturnType<typeof signal<boolean>>;
  };
  let company: ReturnType<typeof signal<{ id: string }>>;
  let user: ReturnType<typeof signal<{ role: string }>>;
  let router: { url: string; navigate: ReturnType<typeof vi.fn> };
  const record = (action: LifecycleAction, allowed = true): LifecycleRecord => ({
    id: 'record-1',
    lifecycle: { [lifecycleWireActions[action]]: { allowed, reasons: allowed ? [] : [blocked] } },
  });

  beforeEach(() => {
    repository = { execute: vi.fn(() => of({})), get: vi.fn() };
    actions = { saved: new Subject<void>(), notify: vi.fn(), mutating: signal(false) };
    company = signal({ id: 'company-1' });
    user = signal({ role: 'OWNER' });
    router = { url: '/loads', navigate: vi.fn().mockResolvedValue(true) };
    TestBed.configureTestingModule({
      providers: [
        { provide: LifecycleRepository, useValue: repository },
        { provide: ActionsService, useValue: actions },
        { provide: AuthStore, useValue: { company, user } },
        { provide: Router, useValue: router },
      ],
    });
    service = TestBed.inject(LifecycleActionsService);
    TestBed.tick();
  });

  it('keeps lifecycle history operations without inventing cancellation eligibility', () => {
    for (const resource of Object.keys(lifecycleResources)) {
      const items = service.menuItems(resource, { id: 'record-1' });
      expect(items.map((item) => item.label)).toContain('Delete');
      expect(items.every((item) => !item.disabled)).toBe(true);
      expect(items.map((item) => item.label)).not.toContain('Cancel');
    }
  });

  it('confirms payment deletion before sending DELETE', async () => {
    const payment = { id: 'payment-1' };
    const items = service.menuItems(AppRessource.PAYMENTS, payment);
    expect(items.map((item) => item.label)).toEqual(['Delete']);
    await service.perform(AppRessource.PAYMENTS, payment, 'Payment REF-1', LifecycleAction.DELETE);
    expect(repository.execute).not.toHaveBeenCalled();
    expect(service.selection()?.action).toBe(LifecycleAction.DELETE);
    await service.submit({});
    expect(repository.execute).toHaveBeenCalledExactlyOnceWith(
      AppRessource.PAYMENTS,
      payment.id,
      LifecycleAction.DELETE,
      {},
    );
  });

  it('sends a cached blocked delete to the server and accepts current eligibility', async () => {
    await service.perform(
      AppRessource.LOADS,
      record(LifecycleAction.DELETE, false),
      'L-101',
      LifecycleAction.DELETE,
    );
    expect(repository.execute).not.toHaveBeenCalled();
    await service.submit({});
    expect(repository.execute).toHaveBeenCalledWith(
      AppRessource.LOADS,
      'record-1',
      LifecycleAction.DELETE,
      {},
    );
    expect(service.selection()).toBeNull();
    expect(actions.notify).toHaveBeenCalledOnce();
  });

  it.each([
    LifecycleAction.DEACTIVATE,
    LifecycleAction.ACTIVATE,
    LifecycleAction.ARCHIVE,
    LifecycleAction.DISMISS,
    LifecycleAction.REMOVE_ADJUSTMENT,
  ] as const)('executes allowed %s directly and refreshes records', async (action) => {
    const refreshed = vi.fn();
    actions.saved.subscribe(refreshed);
    await service.perform(AppRessource.LOADS, record(action), 'L-101', action);
    expect(repository.execute).toHaveBeenCalledWith(AppRessource.LOADS, 'record-1', action, {});
    expect(service.selection()).toBeNull();
    expect(refreshed).toHaveBeenCalledOnce();
    expect(actions.notify).toHaveBeenCalledOnce();
    expect(service.busy()).toBe(false);
  });

  it.each([LifecycleAction.CANCEL, LifecycleAction.VOID] as const)(
    'collects a reason before %s',
    async (action) => {
      await service.perform(AppRessource.LOADS, record(action), 'L-101', action);
      expect(service.selection()?.action).toBe(action);
      expect(repository.execute).not.toHaveBeenCalled();
      await service.submit({ reason: 'Entered by mistake' });
      expect(repository.execute).toHaveBeenCalledWith(AppRessource.LOADS, 'record-1', action, {
        reason: 'Entered by mistake',
      });
    },
  );

  it('submits cancellation even when cached eligibility is blocked', async () => {
    await service.perform(
      AppRessource.LOADS,
      record(LifecycleAction.CANCEL, false),
      'L-101',
      LifecycleAction.CANCEL,
    );
    await service.submit({ reason: 'Cancel it' });
    expect(repository.execute).toHaveBeenCalledWith(
      AppRessource.LOADS,
      'record-1',
      LifecycleAction.CANCEL,
      {
        reason: 'Cancel it',
      },
    );
    expect(service.selection()).toBeNull();
  });

  it('opens server reasons and refreshes eligibility after a stale allowed action is rejected', async () => {
    repository.execute.mockReturnValue(
      throwError(() => Object.assign(new Error('Conflict'), { reasons: [blocked] })),
    );
    repository.get.mockReturnValue(of(record(LifecycleAction.DELETE, false)));
    await service.perform(
      AppRessource.LOADS,
      record(LifecycleAction.DELETE),
      'L-101',
      LifecycleAction.DELETE,
    );
    await service.submit({});
    expect(service.selection()?.record.lifecycle?.delete?.allowed).toBe(false);
    expect(service.reasons()).toEqual([blocked]);
    expect(service.error()).toBe('Conflict');
    expect(service.busy()).toBe(false);
    repository.execute.mockReturnValue(of({}));
    await service.submit({});
    expect(repository.execute).toHaveBeenCalledTimes(2);
    expect(service.selection()).toBeNull();
  });

  it('keeps an error dialog usable when both execution and refresh fail', async () => {
    repository.execute.mockReturnValue(throwError(() => new Error('Network unavailable')));
    repository.get.mockReturnValue(throwError(() => new Error('Network unavailable')));
    await service.perform(
      AppRessource.LOADS,
      record(LifecycleAction.DELETE),
      'L-101',
      LifecycleAction.DELETE,
    );
    await service.submit({});
    expect(service.selection()?.action).toBe(LifecycleAction.DELETE);
    expect(service.error()).toBe('Network unavailable');
    expect(service.busy()).toBe(false);
  });

  it('navigates away after deleting the open detail record', async () => {
    router.url = '/loads/record-1?tab=overview';
    await service.perform(
      AppRessource.LOADS,
      record(LifecycleAction.DELETE),
      'L-101',
      LifecycleAction.DELETE,
    );
    await service.submit({});
    expect(router.navigate).toHaveBeenCalledWith(['/', 'loads']);
  });

  it('enforces permissions for both menu visibility and direct invocation', async () => {
    user.set({ role: 'DISPATCHER' });
    expect(service.menuItems(AppRessource.INVOICES, record(LifecycleAction.DELETE))).toEqual([]);
    await service.perform(
      AppRessource.INVOICES,
      record(LifecycleAction.DELETE),
      'INV-1',
      LifecycleAction.DELETE,
    );
    expect(repository.execute).not.toHaveBeenCalled();
    expect(service.selection()).toBeNull();
  });

  it('prevents duplicate execution while a request is pending', async () => {
    const pending = new Subject<unknown>();
    repository.execute.mockReturnValue(pending);
    await service.perform(
      AppRessource.LOADS,
      record(LifecycleAction.DELETE),
      'L-101',
      LifecycleAction.DELETE,
    );
    const first = service.submit({});
    await service.perform(
      AppRessource.LOADS,
      record(LifecycleAction.DELETE),
      'L-101',
      LifecycleAction.DELETE,
    );
    await service.submit({});
    expect(repository.execute).toHaveBeenCalledOnce();
    expect(service.menuItems(AppRessource.LOADS, record(LifecycleAction.DELETE))[0].disabled).toBe(
      true,
    );
    pending.next({});
    pending.complete();
    await first;
    expect(service.busy()).toBe(false);
  });

  it('ignores a response from a previous company', async () => {
    const pending = new Subject<unknown>();
    repository.execute.mockReturnValue(pending);
    await service.perform(
      AppRessource.LOADS,
      record(LifecycleAction.DELETE),
      'L-101',
      LifecycleAction.DELETE,
    );
    const first = service.submit({});
    company.set({ id: 'company-2' });
    TestBed.tick();
    pending.error(Object.assign(new Error('Conflict'), { reasons: [blocked] }));
    await first;
    expect(service.selection()).toBeNull();
    expect(repository.get).not.toHaveBeenCalled();
    expect(actions.notify).not.toHaveBeenCalled();
  });

  it('preserves history access alongside action-specific eligibility', () => {
    const row = {
      ...record(LifecycleAction.DELETE, false),
      cancelledAt: '2026-10-30T00:00:00Z',
      cancellationReason: 'Duplicate',
    };
    const items = service.menuItems(AppRessource.LOADS, row);
    items.find((item) => item.label === 'View lifecycle history')?.command?.({});
    expect(service.selection()?.record).toBe(row);
    expect(service.selection()?.action).toBeUndefined();
  });
});
