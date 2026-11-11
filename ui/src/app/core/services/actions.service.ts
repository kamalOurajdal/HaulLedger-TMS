import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { firstValueFrom, isObservable, Observable, Subject } from 'rxjs';
import { ApiClient } from '../../data-access/http/api-client';
import {
  RecordAction,
  recordActionLabels,
  RecordInput,
  RecordReason,
  RecordResource,
  RecordState,
  recordWireActions,
} from '../../domain/models/record-state';
import { AuthStore } from '../auth/auth-store';
import { AppRessource } from '../config/domain-options';

function resourcePath(resource: AppRessource) {
  return resource === AppRessource.EXPENCE_CATEGORIES
    ? 'expense-categories'
    : resource.toLowerCase().replaceAll('_', '-');
}

interface Selection {
  resource: RecordResource;
  record: RecordState;
  label: string;
  action?: RecordAction;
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

  mutating = signal(false);
  async run(action: () => unknown | Promise<unknown>) {
    if (this.mutating()) return;
    this.mutating.set(true);
    try {
      const result = action();
      if (isObservable(result)) await firstValueFrom(result);
      else await result;
    } catch (error) {
      this.notify((error as Error).message, 'Could not save', 'error');
    } finally {
      this.mutating.set(false);
    }
  }

  confirm(message: string, accept: () => unknown | Promise<unknown>) {
    this.confirmations.confirm({
      header: 'Confirm action',
      message,
      icon: 'pi pi-exclamation-circle',
      acceptLabel: 'Confirm',
      acceptButtonProps: 'danger',
      rejectButtonProps: {
        label: 'Cancel',
        severity: 'secondary',
        outlined: true,
      },
      rejectLabel: 'Cancel',
      accept: () => this.run(accept),
    });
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

  private readonly api = inject(ApiClient);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  readonly selection = signal<Selection | null>(null);
  readonly busy = signal(false);
  readonly actionBusy = computed(() => this.busy() || this.mutating());
  readonly recordError = signal('');
  readonly serverReasons = signal<RecordReason[]>([]);
  private readonly tenantChange = effect(() => {
    this.auth.company();
    this.selection.set(null);
  });
  readonly recordTitle = computed(() => {
    const selected = this.selection();
    return selected?.action ? `${recordActionLabels[selected.action]} ${selected.label}?` : '';
  });
  readonly reasons = this.serverReasons.asReadonly();

  async perform(
    resource: RecordResource,
    record: RecordState,
    label: string,
    action: RecordAction,
  ) {
    if (!record.id || this.actionBusy() || !this.canManage(resource)) return;
    if (resource === AppRessource.MAINTENANCE && action === RecordAction.DELETE) {
      const companyId = this.auth.company()?.id;
      this.busy.set(true);
      try {
        const response = await firstValueFrom(
          this.api.get<{ data: RecordState } | RecordState>(
            `${resourcePath(resource)}/${record.id}`,
          ),
        );
        record = 'data' in response ? response.data : response;
      } catch (error) {
        this.notify((error as Error).message, 'Could not load maintenance', 'error');
        return;
      } finally {
        this.busy.set(false);
      }
      if (companyId !== this.auth.company()?.id) return;
    }
    if ([RecordAction.DELETE, RecordAction.CANCEL].includes(action)) {
      this.openRecordAction(resource, record, label, action);
      return;
    }
    this.selection.set(null);
    await this.execute({ resource, record, label, action }, {});
  }
  openRecordAction(
    resource: RecordResource,
    record: RecordState,
    label: string,
    action?: RecordAction,
  ) {
    if (!record.id || this.actionBusy() || !this.canManage(resource)) return;
    this.recordError.set('');
    this.serverReasons.set([]);
    this.selection.set({ resource, record, label, action });
  }
  closeRecordAction() {
    if (!this.busy()) this.selection.set(null);
  }
  async submit(input: RecordInput) {
    const selected = this.selection();
    if (!selected?.action || this.actionBusy() || !this.canManage(selected.resource)) return;
    await this.execute(selected, input);
  }
  private async execute(selected: Selection, input: RecordInput) {
    if (!selected.action) return;
    const companyId = this.auth.company()?.id;
    this.busy.set(true);
    this.recordError.set('');
    this.serverReasons.set([]);
    try {
      await firstValueFrom(
        this.recordRequest(selected.resource, selected.record.id, selected.action, input),
      );
      if (companyId !== this.auth.company()?.id) return;
      this.selection.set(null);
      if (
        selected.action === RecordAction.DELETE &&
        this.router.url.split('?')[0] ===
          `/${resourcePath(selected.resource)}/${selected.record.id}`
      )
        await this.router.navigate(['/', resourcePath(selected.resource)]);
      this.saved.next();
      this.notify(
        `${selected.label}: ${recordActionLabels[selected.action].toLowerCase()} completed.`,
        'Updated',
      );
    } catch (error) {
      if (companyId !== this.auth.company()?.id) return;
      this.selection.set(selected);
      this.recordError.set(error instanceof Error ? error.message : 'Unable to complete action.');
      this.serverReasons.set((error as { reasons?: RecordReason[] }).reasons ?? []);
      this.notify(this.recordError(), 'Could not complete action', 'error');
    } finally {
      this.busy.set(false);
    }
  }

  canManage(resource: AppRessource) {
    const dispatch = [
      AppRessource.LOADS,
      AppRessource.TRIPS,
      AppRessource.TRUCKS,
      AppRessource.TRAILERS,
      AppRessource.DRIVERS,
      AppRessource.CUSTOMERS,
    ];
    const documents = [AppRessource.DOCUMENTS, AppRessource.INBOX];
    return this.auth.hasAccess([
      'OWNER',
      'ADMIN',
      ...(dispatch.includes(resource)
        ? ['DISPATCHER']
        : documents.includes(resource)
          ? ['DISPATCHER', 'ACCOUNTANT']
          : ['ACCOUNTANT']),
    ]);
  }

  private recordRequest(
    resource: AppRessource,
    id: string,
    action: RecordAction,
    input: RecordInput,
  ) {
    const path = `${resourcePath(resource)}/${id}`;
    if (action === RecordAction.DELETE) return this.api.delete(path);
    if (action === RecordAction.REMOVE_ADJUSTMENT)
      return this.api.delete(`${path}/driver-adjustment`);
    return this.api.post(`${path}/${recordWireActions[action]}`, input);
  }

  confirmFor(resource: AppRessource, message: string, command: () => unknown) {
    if (this.actionBusy() || !this.canManage(resource)) return;
    const companyId = this.auth.company()?.id;
    this.confirm(message, () => {
      if (companyId === this.auth.company()?.id && !this.busy() && this.canManage(resource))
        return command();
      return undefined;
    });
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
