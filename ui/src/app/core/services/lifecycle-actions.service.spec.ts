import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { LifecycleRepository } from '../../data-access/http/lifecycle.repository';
import {
  LifecycleAction,
  LifecycleRecord,
  lifecycleResources,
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
  let actions: { saved: Subject<void>; notify: ReturnType<typeof vi.fn> };
  let company: ReturnType<typeof signal<{ id: string }>>;
  let user: ReturnType<typeof signal<{ role: string }>>;
  let router: { url: string; navigate: ReturnType<typeof vi.fn> };
  const record = (action: LifecycleAction, allowed = true): LifecycleRecord => ({
    id: 'record-1',
    lifecycle: { [action]: { allowed, reasons: allowed ? [] : [blocked] } },
  });

  beforeEach(() => {
    repository = { execute: vi.fn(() => of({})), get: vi.fn() };
    actions = { saved: new Subject<void>(), notify: vi.fn() };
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

  it('shows clickable blocked actions for every supported resource', () => {
    for (const resource of Object.keys(lifecycleResources)) {
      const items = service.menuItems(resource, record('delete', false));
      expect(items.map((item) => item.label)).toEqual(['Delete']);
      expect(items[0].disabled).toBe(false);
      items[0].command?.({});
      expect(service.selection()?.resource).toBe(resource);
      expect(service.reasons()).toEqual([blocked]);
      expect(service.title()).toContain('Cannot delete');
    }
    expect(repository.execute).not.toHaveBeenCalled();
  });

  it.each(['delete', 'deactivate', 'activate', 'archive', 'dismiss', 'remove-adjustment'] as const)(
    'executes allowed %s directly and refreshes records',
    async (action) => {
      const refreshed = vi.fn();
      actions.saved.subscribe(refreshed);
      await service.perform('loads', record(action), 'L-101', action);
      expect(repository.execute).toHaveBeenCalledWith('loads', 'record-1', action, {});
      expect(service.selection()).toBeNull();
      expect(refreshed).toHaveBeenCalledOnce();
      expect(actions.notify).toHaveBeenCalledOnce();
      expect(service.busy()).toBe(false);
    },
  );

  it.each(['cancel', 'void', 'reverse'] as const)('collects a reason before %s', async (action) => {
    await service.perform('loads', record(action), 'L-101', action);
    expect(service.selection()?.action).toBe(action);
    expect(repository.execute).not.toHaveBeenCalled();
    await service.submit({ reason: 'Entered by mistake' });
    expect(repository.execute).toHaveBeenCalledWith('loads', 'record-1', action, {
      reason: 'Entered by mistake',
    });
  });

  it('does not submit blocked actions and uses an action-specific title', async () => {
    await service.perform('loads', record('cancel', false), 'L-101', 'cancel');
    await service.submit({ reason: 'Cancel it' });
    expect(service.title()).toBe('Cannot cancel L-101');
    expect(repository.execute).not.toHaveBeenCalled();
  });

  it('opens server reasons and refreshes eligibility after a stale allowed action is rejected', async () => {
    repository.execute.mockReturnValue(
      throwError(() => Object.assign(new Error('Conflict'), { reasons: [blocked] })),
    );
    repository.get.mockReturnValue(of(record('delete', false)));
    await service.perform('loads', record('delete'), 'L-101', 'delete');
    expect(service.selection()?.record.lifecycle?.delete?.allowed).toBe(false);
    expect(service.reasons()).toEqual([blocked]);
    expect(service.error()).toBe('Conflict');
    expect(service.busy()).toBe(false);
    await service.submit({});
    expect(repository.execute).toHaveBeenCalledOnce();
  });

  it('keeps an error dialog usable when both execution and refresh fail', async () => {
    repository.execute.mockReturnValue(throwError(() => new Error('Network unavailable')));
    repository.get.mockReturnValue(throwError(() => new Error('Network unavailable')));
    await service.perform('loads', record('delete'), 'L-101', 'delete');
    expect(service.selection()?.action).toBe('delete');
    expect(service.error()).toBe('Network unavailable');
    expect(service.busy()).toBe(false);
  });

  it('navigates away after deleting the open detail record', async () => {
    router.url = '/loads/record-1?tab=overview';
    await service.perform('loads', record('delete'), 'L-101', 'delete');
    expect(router.navigate).toHaveBeenCalledWith(['/', 'loads']);
  });

  it('enforces permissions for both menu visibility and direct invocation', async () => {
    user.set({ role: 'DISPATCHER' });
    expect(service.menuItems('invoices', record('delete'))).toEqual([]);
    await service.perform('invoices', record('delete'), 'INV-1', 'delete');
    expect(repository.execute).not.toHaveBeenCalled();
    expect(service.selection()).toBeNull();
  });

  it('prevents duplicate execution while a request is pending', async () => {
    const pending = new Subject<unknown>();
    repository.execute.mockReturnValue(pending);
    const first = service.perform('loads', record('delete'), 'L-101', 'delete');
    await service.perform('loads', record('delete'), 'L-101', 'delete');
    expect(repository.execute).toHaveBeenCalledOnce();
    expect(service.menuItems('loads', record('delete'))[0].disabled).toBe(true);
    pending.next({});
    pending.complete();
    await first;
    expect(service.busy()).toBe(false);
  });

  it('ignores a response from a previous company', async () => {
    const pending = new Subject<unknown>();
    repository.execute.mockReturnValue(pending);
    const first = service.perform('loads', record('delete'), 'L-101', 'delete');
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
      ...record('delete', false),
      cancelledAt: '2026-10-30T00:00:00Z',
      cancellationReason: 'Duplicate',
    };
    const items = service.menuItems('loads', row);
    items.find((item) => item.label === 'View lifecycle history')?.command?.({});
    expect(service.selection()?.record).toBe(row);
    expect(service.selection()?.action).toBeUndefined();
  });
});
