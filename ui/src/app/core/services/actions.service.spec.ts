import { DynamicDialogRef } from 'primeng/dynamicdialog';
import { provideFormDialog } from '../../testing/form-dialog';
import { configureFormDialog } from '../../testing/form-dialog';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, Subject, throwError } from 'rxjs';
import { AuthStore } from '../auth/auth-store';
import { ActionsService } from './actions.service';

describe('shared command execution', () => {
  const company = signal({ id: 'company-1' });
  let service: ActionsService;
  let confirmations: { confirm: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> };
  let messages: { add: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    company.set({ id: 'company-1' });
    confirmations = { confirm: vi.fn(), close: vi.fn() };
    messages = { add: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        ...provideFormDialog(true),
        { provide: AuthStore, useValue: { company } },
        { provide: ConfirmationService, useValue: confirmations },
        { provide: MessageService, useValue: messages },
      ],
    });
    service = TestBed.inject(ActionsService);
    TestBed.tick();
  });
  it('runs an accepted command exactly once, inside run(), and refreshes on success', async () => {
    const saved = vi.fn();
    service.saved.subscribe(saved);
    const command = vi.fn(() => {
      expect(service.mutating()).toBe(true);
      return service.mutate(of({}), 'Updated.');
    });
    service.confirm(
      {
        header: 'Delete?',
        message: 'Delete this item.',
        effects: ['One consequence'],
        warning: 'Cannot be undone.',
        acceptLabel: 'Delete',
      },
      command,
    );
    expect(command).not.toHaveBeenCalled();
    const confirmation = confirmations.confirm.mock.calls[0][0];
    expect(confirmation.effects).toEqual(['One consequence']);
    await confirmation.accept();
    await confirmation.accept();
    expect(command).toHaveBeenCalledOnce();
    expect(saved).toHaveBeenCalledOnce();
    expect(messages.add).toHaveBeenCalledWith(
      expect.objectContaining({ detail: 'Updated.', severity: 'success' }),
    );
  });
  it('rejects without running and replaces rich content with a simple confirmation', async () => {
    const command = vi.fn();
    service.confirm({ header: 'Delete', message: 'Delete?', effects: ['Old effect'] }, command);
    const old = confirmations.confirm.mock.calls[0][0];
    old.reject();
    await old.accept();
    service.confirm('Continue?', command);
    const simple = confirmations.confirm.mock.calls[1][0];
    expect(simple.effects).toBeUndefined();
    expect(simple.warning).toBeUndefined();
    await simple.accept();
    expect(command).toHaveBeenCalledOnce();
  });
  it('invalidates a replaced confirmation and one opened in another company', async () => {
    const command = vi.fn();
    service.confirm('First?', command);
    const first = confirmations.confirm.mock.calls[0][0];
    service.confirm('Second?', command);
    await first.accept();
    expect(command).not.toHaveBeenCalled();
    company.set({ id: 'company-2' });
    await confirmations.confirm.mock.calls[1][0].accept();
    TestBed.tick();
    expect(command).not.toHaveBeenCalled();
    expect(confirmations.close).toHaveBeenCalledOnce();
  });
  it('prevents concurrent actions and suppresses refresh/toasts after a company change', async () => {
    const response = new Subject<unknown>(),
      saved = vi.fn(),
      duplicate = vi.fn();
    service.saved.subscribe(saved);
    const pending = service.run(() => service.mutate(response, 'Saved.'));
    await service.run(duplicate);
    service.confirm('Continue?', duplicate);
    expect(duplicate).not.toHaveBeenCalled();
    expect(confirmations.confirm).not.toHaveBeenCalled();
    company.set({ id: 'company-2' });
    response.next({});
    response.complete();
    await pending;
    expect(saved).not.toHaveBeenCalled();
    expect(messages.add).not.toHaveBeenCalled();
    expect(service.actionBusy()).toBe(false);
  });
  it('preserves structured blocking reasons and links without refreshing or claiming success', async () => {
    const saved = vi.fn();
    service.saved.subscribe(saved);
    const reasons = [
      { code: 'DEPENDENCY', message: 'Remove active trip first.', href: '/trips/1' },
    ];
    const success = await service.run(() =>
      service.mutate(
        throwError(() => Object.assign(new Error('Blocked'), { reasons })),
        'Deleted.',
      ),
    );
    expect(success).toBe(false);
    expect(saved).not.toHaveBeenCalled();
    expect(messages.add).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        severity: 'error',
        sticky: true,
        data: { message: 'Blocked', reasons },
      }),
    );
  });
  it('keeps form open, close and finish behavior', async () => {
    const saved = vi.fn();
    service.saved.subscribe(saved);
    const ref = TestBed.inject(DynamicDialogRef);
    const discard = vi.fn();
    service.registerDialog(ref, () => true, discard);
    service.confirm('Discard unsaved changes?', () => service.discardDialogs());
    expect(service.dialogOpen()).toBe(true);
    await confirmations.confirm.mock.calls[0][0].accept();
    expect(service.dialogOpen()).toBe(false);
    expect(discard).toHaveBeenCalledOnce();
    await service.finish('Saved.');
    expect(saved).toHaveBeenCalledOnce();
  });
});
