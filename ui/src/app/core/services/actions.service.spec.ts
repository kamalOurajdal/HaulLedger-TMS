import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, Subject, throwError } from 'rxjs';
import { ApiClient } from '../../data-access/http/api-client';
import { RecordAction } from '../../domain/models/record-state';
import { AuthStore } from '../auth/auth-store';
import { AppRessource } from '../config/domain-options';
import { ActionsService } from './actions.service';

describe('shared action execution', () => {
  const company = signal({ id: 'company-1' });
  const user = signal({ role: 'OWNER' });
  const record = { id: 'record-1' };
  let service: ActionsService;
  let api: {
    get: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  let messages: { add: ReturnType<typeof vi.fn> };
  let confirmations: { confirm: ReturnType<typeof vi.fn> };
  let router: { url: string; navigate: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    company.set({ id: 'company-1' });
    user.set({ role: 'OWNER' });
    api = {
      get: vi.fn(() => of({ data: record })),
      post: vi.fn(() => of({})),
      delete: vi.fn(() => of({})),
    };
    messages = { add: vi.fn() };
    confirmations = { confirm: vi.fn() };
    router = { url: '/loads', navigate: vi.fn().mockResolvedValue(true) };
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiClient, useValue: api },
        {
          provide: AuthStore,
          useValue: { company, user, hasAccess: AuthStore.prototype.hasAccess },
        },
        { provide: MessageService, useValue: messages },
        { provide: ConfirmationService, useValue: confirmations },
        { provide: Router, useValue: router },
      ],
    });
    service = TestBed.inject(ActionsService);
    TestBed.tick();
  });

  it('confirms deletion, refreshes records, and leaves a deleted detail page', async () => {
    router.url = '/loads/record-1?tab=overview';
    const saved = vi.fn();
    service.saved.subscribe(saved);
    await service.perform(AppRessource.LOADS, record, 'L-1', RecordAction.DELETE);
    expect(api.delete).not.toHaveBeenCalled();
    await service.submit({});
    expect(api.delete).toHaveBeenCalledExactlyOnceWith('loads/record-1');
    expect(router.navigate).toHaveBeenCalledWith(['/', 'loads']);
    expect(saved).toHaveBeenCalledOnce();
    expect(service.selection()).toBeNull();
  });

  it('loads the full maintenance record before confirming its expenses', async () => {
    const maintenance = { ...record, expenses: [{ id: 'expense-1', amount: '100' }], cost: '100' };
    api.get.mockReturnValue(of({ data: maintenance }));
    await service.perform(AppRessource.MAINTENANCE, record, 'Service', RecordAction.DELETE);
    expect(api.get).toHaveBeenCalledWith('maintenance/record-1');
    expect(service.selection()?.record).toEqual(maintenance);
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('submits cancellation details and retains server rejection reasons for retry', async () => {
    const reasons = [
      { code: 'DEPENDENCY', message: 'Resolve the active trip first.', href: '/trips/1' },
    ];
    api.post.mockReturnValueOnce(
      throwError(() => Object.assign(new Error('Conflict'), { reasons })),
    );
    await service.perform(AppRessource.TRIPS, record, 'T-1', RecordAction.CANCEL);
    const input = {
      reason: 'Cancelled by customer',
      endDate: '2026-11-11T12:00:00Z',
      endOdometer: '100',
    };
    await service.submit(input);
    expect(api.post).toHaveBeenCalledWith('trips/record-1/cancel', input);
    expect(service.reasons()).toEqual(reasons);
    expect(service.recordError()).toBe('Conflict');
    expect(service.selection()).not.toBeNull();
    expect(service.busy()).toBe(false);
    await service.submit(input);
    expect(service.selection()).toBeNull();
  });

  it('rechecks permissions before submitting an already-open confirmation', async () => {
    await service.perform(AppRessource.INVOICES, record, 'Invoice', RecordAction.DELETE);
    user.set({ role: 'DISPATCHER' });
    await service.submit({});
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('rejects stale confirmations after a company change', async () => {
    const mutate = vi.fn();
    service.confirmFor(AppRessource.LOADS, 'Continue?', mutate);
    company.set({ id: 'company-2' });
    await confirmations.confirm.mock.calls[0][0].accept();
    expect(mutate).not.toHaveBeenCalled();
  });

  it('prevents duplicate submission and ignores a previous company response', async () => {
    const response = new Subject<unknown>();
    api.delete.mockReturnValue(response);
    const saved = vi.fn();
    service.saved.subscribe(saved);
    await service.perform(AppRessource.LOADS, record, 'L-1', RecordAction.DELETE);
    const pending = service.submit({});
    await service.submit({});
    expect(api.delete).toHaveBeenCalledOnce();
    company.set({ id: 'company-2' });
    TestBed.tick();
    response.next({});
    response.complete();
    await pending;
    expect(saved).not.toHaveBeenCalled();
    expect(messages.add).not.toHaveBeenCalled();
    expect(service.busy()).toBe(false);
  });

  it('uses the existing adjustment endpoint', async () => {
    await service.perform(AppRessource.EXPENSES, record, 'Expense', RecordAction.REMOVE_ADJUSTMENT);
    expect(api.delete).toHaveBeenCalledExactlyOnceWith('expenses/record-1/driver-adjustment');
  });
});
