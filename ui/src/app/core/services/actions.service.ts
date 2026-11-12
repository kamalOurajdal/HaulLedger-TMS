import { effect, inject, Injectable, signal, Type } from '@angular/core';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { firstValueFrom, isObservable, Observable, Subject } from 'rxjs';
import { commandFailure } from '../../shared/utils/command-failure';
import { managementRoles } from '../auth/action-permissions';
import { AuthStore } from '../auth/auth-store';
import { AppRessource } from '../config/domain-options';
import { DialogService, DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';

export interface ConfirmOptions {
  header: string;
  message: string;
  effects?: string[];
  warning?: string;
  acceptLabel?: string;
}

@Injectable({ providedIn: 'root' })
export class ActionsService {
  private messages = inject(MessageService);
  private confirmations = inject(ConfirmationService);
  private dialogService = inject(DialogService);
  private readonly dialogs = new Map<
    DynamicDialogRef,
    { dirty: () => boolean; discard: () => void }
  >();
  readonly saved = new Subject<void>();
  readonly dialogOpen = signal(false);

  hasUnsavedChanges() {
    return [...this.dialogs.values()].some((dialog) => dialog.dirty());
  }

  registerDialog(ref: DynamicDialogRef, dirty: () => boolean, discard: () => void) {
    const registration = { dirty, discard };
    this.dialogs.set(ref, registration);
    this.dialogOpen.set(true);
    return () => {
      if (this.dialogs.get(ref) === registration) this.dialogs.delete(ref);
      this.dialogOpen.set(this.dialogs.size > 0);
    };
  }

  discardDialogs() {
    for (const dialog of [...this.dialogs.values()]) dialog.discard();
    this.dialogs.clear();
    this.dialogOpen.set(false);
  }

  notify(detail: string, summary = 'Saved', severity = 'success') {
    this.messages.add({ severity, summary, detail, life: 4000 });
  }

  readonly mutating = signal(false);
  readonly actionBusy = this.mutating.asReadonly();
  private readonly auth = inject(AuthStore);
  private confirmationVersion = 0;
  private companyId = this.auth.company()?.id;
  private readonly tenantChange = effect(() => {
    const companyId = this.auth.company()?.id;
    if (companyId === this.companyId) return;
    this.companyId = companyId;
    this.confirmationVersion++;
    this.confirmations.close();
    this.discardDialogs();
  });

  async run(action: () => unknown | Promise<unknown>) {
    if (this.actionBusy()) return false;
    const companyId = this.auth.company()?.id;
    this.mutating.set(true);
    try {
      const result = action();
      if (isObservable(result)) await firstValueFrom(result);
      else await result;
      return companyId === this.auth.company()?.id;
    } catch (error) {
      if (companyId === this.auth.company()?.id) {
        const failure = commandFailure(error);
        this.messages.add({
          severity: 'error',
          summary: 'Could not complete action',
          detail: failure.message,
          data: failure,
          sticky: failure.reasons.length > 0,
          life: 6000,
        });
      }
      return false;
    } finally {
      this.mutating.set(false);
    }
  }

  confirm(message: string | ConfirmOptions, accept: () => unknown | Promise<unknown>) {
    if (this.actionBusy()) return;
    const companyId = this.auth.company()?.id;
    const version = ++this.confirmationVersion;
    let settled = false;
    const confirmation: Confirmation & Partial<ConfirmOptions> = {
      header: 'Confirm action',
      acceptLabel: 'Confirm',
      ...(typeof message === 'string' ? { message } : message),
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      rejectLabel: 'Cancel',
      defaultFocus: 'reject',
      accept: () => {
        if (settled || version !== this.confirmationVersion) return;
        settled = true;
        if (companyId !== this.auth.company()?.id || this.actionBusy()) return;
        return this.run(accept);
      },
      reject: () => {
        settled = true;
      },
    };
    this.confirmations.confirm(confirmation);
  }

  show(component: Type<unknown>, config: DynamicDialogConfig = {}): DynamicDialogRef | null {
    const ref = this.dialogService.open(component, {
      modal: true,
      width: '50vw',
      // Forms close through FormWorkflow so dirty-state confirmation cannot be bypassed.
      closable: false,
      closeOnEscape: false,
      dismissableMask: false,
      contentStyle: { overflow: 'auto' },
      breakpoints: {
        '960px': '75vw',
        '640px': '90vw',
      },
      ...config,
    });
    if (ref) {
      if (!this.dialogs.has(ref))
        this.registerDialog(
          ref,
          () => false,
          () => ref.close(),
        );
      ref.onClose.subscribe(() => {
        this.dialogs.delete(ref);
        this.dialogOpen.set(this.dialogs.size > 0);
      });
    }

    return ref;
  }

  finish(message: string) {
    this.notify(message);
    this.saved.next();
  }

  export(name: string) {
    this.notify(name + ' export is not available yet.', 'Export unavailable', 'info');
  }

  // Still used by form/detail entry points. Resource actions share these role definitions.
  canManage(resource: AppRessource) {
    return this.auth.hasAccess(managementRoles(resource));
  }

  async mutate(request: Observable<unknown>, message: string) {
    const companyId = this.auth.company()?.id;
    await firstValueFrom(request);
    if (companyId !== this.auth.company()?.id) return;
    this.saved.next();
    this.notify(message);
  }

  uploadDocument() {
    this.notify(
      'File storage is not configured. Existing document metadata is available in Documents.',
      'Uploads unavailable',
      'info',
    );
  }
}
