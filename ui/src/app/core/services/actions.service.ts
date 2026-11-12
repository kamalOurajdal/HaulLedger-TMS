import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { firstValueFrom, isObservable, Observable, Subject } from 'rxjs';
import { commandFailure } from '../../shared/utils/command-failure';
import { managementRoles } from '../auth/action-permissions';
import { AuthStore } from '../auth/auth-store';
import { AppRessource } from '../config/domain-options';

export interface ConfirmOptions {
  header: string;
  message: string;
  effects?: string[];
  warning?: string;
  acceptLabel?: string;
}

@Injectable({ providedIn: 'root' })
export class ActionsService {
  readonly saved = new Subject<void>();
  preparing = signal(false);
  private messages = inject(MessageService);
  private confirmations = inject(ConfirmationService);
  visible = signal(false);
  title = signal('');
  context = '';

  /** Initial values supplied by the caller for the active form. */
  values: Record<string, string | number | boolean> = {};

  afterSave: (() => unknown | Promise<unknown>) | null = null;

  dirtyCheck: (() => boolean) | null = null;

  notify(detail: string, summary = 'Saved', severity = 'success') {
    this.messages.add({ severity, summary, detail, life: 4000 });
  }

  readonly mutating = signal(false);
  readonly actionBusy = computed(() => this.preparing() || this.mutating());
  private readonly auth = inject(AuthStore);
  private confirmationVersion = 0;
  private companyId = this.auth.company()?.id;
  private readonly tenantChange = effect(() => {
    const companyId = this.auth.company()?.id;
    if (companyId === this.companyId) return;
    this.companyId = companyId;
    this.confirmationVersion++;
    this.confirmations.close();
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

  confirmFor(message: string | ConfirmOptions, command: () => unknown | Promise<unknown>) {
    if (this.actionBusy()) return;
    this.confirm(message, command);
  }

  async open(
    type: string,
    context = '',
    initialValues: Record<string, string | number | boolean> = {},
  ) {
    if (this.preparing()) return;
    this.afterSave = null;
    this.dirtyCheck = null;
    this.values = initialValues;
    this.title.set(type);
    this.context = context;
    this.visible.set(true);
  }

  close() {
    if (this.dirtyCheck?.())
      this.confirm('Discard unsaved changes?', () => {
        this.visible.set(false);
        this.dirtyCheck = null;
      });
    else this.visible.set(false);
  }

  async finish(message: string) {
    this.dirtyCheck = null;
    const afterSave = this.afterSave;
    this.afterSave = null;
    this.visible.set(false);
    this.notify(message);
    this.saved.next();
    try {
      await afterSave?.();
    } catch (error) {
      this.notify(
        'The record was saved, but the follow-up failed: ' + (error as Error).message,
        'Follow-up incomplete',
        'warn',
      );
    }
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
    if (this.preparing()) return;
    this.notify(
      'File storage is not configured. Existing document metadata is available in Documents.',
      'Uploads unavailable',
      'info',
    );
  }
}
