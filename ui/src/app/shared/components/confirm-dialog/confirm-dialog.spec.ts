import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { provideFormDialog } from '../../../testing/form-dialog';
import { ConfirmDialog } from './confirm-dialog';

describe('shared rich confirmation template', () => {
  it('renders consequences and warning, rejects, then accepts a simple confirmation without stale content', async () => {
    TestBed.configureTestingModule({
      imports: [ConfirmDialog],
      providers: [
        ...provideFormDialog(true),
        ConfirmationService,
        MessageService,
        providePrimeNG({ unstyled: true }),
        { provide: AuthStore, useValue: { company: signal({ id: 'company-1' }) } },
      ],
    });
    const fixture = TestBed.createComponent(ConfirmDialog),
      commands = TestBed.inject(ActionsService);
    fixture.detectChanges();
    const command = vi.fn();
    commands.confirm(
      {
        header: 'Delete invoice?',
        message: 'Permanently delete this invoice.',
        effects: ['All payment records will also be deleted.'],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete invoice',
      },
      command,
    );
    fixture.detectChanges();
    await fixture.whenStable();
    const text = document.body.textContent;
    expect(text).toContain('What will happen');
    expect(text).toContain('All payment records');
    expect(text).toContain('This cannot be undone.');
    expect(command).not.toHaveBeenCalled();
    const button = (label: string) =>
      Array.from(document.body.querySelectorAll('button')).find(
        (element: any) => element.textContent.trim() === label,
      ) as HTMLButtonElement;
    button('Cancel').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(command).not.toHaveBeenCalled();
    commands.confirm('Continue?', command);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.body.textContent).not.toContain('All payment records');
    button('Confirm').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(command).toHaveBeenCalledOnce();
  });
});
