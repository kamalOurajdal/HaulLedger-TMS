import { Injectable, Injector, inject, signal } from '@angular/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ActiveResource } from '../../data-access/http/active-resource';
import { ApiRecord, collectionKey } from '../../data-access/http/api-types';
import { featureService } from '../../data-access/http/feature-registry';
import { WorkspaceRepository } from '../../data-access/http/workspace.repository';
@Injectable({ providedIn: 'root' })
export class ActionsService {
  private fallback = inject(WorkspaceRepository);
  private injector = inject(Injector);
  private active = inject(ActiveResource);
  preparing = signal(false);
  private messages = inject(MessageService);
  private confirmations = inject(ConfirmationService);
  visible = signal(false);
  title = signal('');
  context = '';
  /** Legacy inbox suggested fields are review hints, never silently committed. */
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
      await action();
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
      rejectLabel: 'Cancel',
      accept: () => this.run(accept),
    });
  }
  async open(type: string, context = '') {
    if (this.preparing()) return;
    if (type === 'Upload Document') {
      this.notify(
        'File storage is not configured. Existing document metadata is available in Documents.',
        'Uploads unavailable',
        'info',
      );
      return;
    }
    const owner: Record<string, string> = {
      'New Load': 'loads',
      'Edit Load': 'loads',
      'Dispatch Load': 'loads',
      'Assign to Trip': 'loads',
      'Assign Existing Load': 'loads',
      'New Trip': 'trips',
      'Add Truck': 'trucks',
      'Edit Truck': 'trucks',
      'Add Trailer': 'trailers',
      'Edit Trailer': 'trailers',
      'Add Driver': 'drivers',
      'Edit Driver': 'drivers',
      'Add Customer': 'customers',
      'Edit Customer': 'customers',
      'Add Vendor': 'vendors',
      'Edit Vendor': 'vendors',
      'Add Expense': 'expenses',
      'Add Fuel': 'fuel',
      'Add Maintenance': 'maintenance',
      'Add Maintenance Record': 'maintenance',
      'Create Invoice': 'invoices',
      'Edit Invoice': 'invoices',
      'Record Payment': 'payments',
      'Create Settlement': 'settlements',
      'Add Per Diem': 'per-diems',
    };
    const repository = featureService(this.injector, owner[type])?.repository ?? this.fallback;
    this.preparing.set(true);
    try {
      const resources: Record<string, string[]> = {
        'New Load': ['customers'],
        'Edit Load': ['customers'],
        'New Trip': ['trucks', 'trailers', 'drivers'],
        'Dispatch Load': ['trips', 'trucks', 'trailers', 'drivers'],
        'Assign to Trip': ['trips', 'trucks', 'trailers', 'drivers'],
        'Assign Existing Load': ['loads'],
        'Add Expense': [
          'expense-categories',
          'vendors',
          'trucks',
          'trailers',
          'drivers',
          'trips',
          'loads',
        ],
        'Add Fuel': ['expense-categories', 'vendors', 'trucks', 'drivers', 'trips', 'loads'],
        'Add Maintenance': ['expense-categories', 'vendors', 'trucks', 'trailers'],
        'Add Maintenance Record': ['expense-categories', 'vendors', 'trucks', 'trailers'],
        'Create Invoice': ['customers'],
        'Edit Invoice': ['customers'],
        'Record Payment': ['invoices'],
        'Add Per Diem': ['drivers', 'trips'],
        'Create Settlement': ['drivers'],
      };
      await Promise.all(
        (resources[type] ?? []).map((resource) =>
          repository.options(
            resource,
            '',
            ['New Trip', 'Dispatch Load', 'Assign to Trip', 'Assign Existing Load'].includes(type)
              ? 'available'
              : '',
          ),
        ),
      );
      const detail =
        type === 'Dispatch Load' || type === 'Assign to Trip'
          ? 'loads'
          : type === 'Edit Customer'
            ? 'customers'
            : type === 'Edit Vendor'
              ? 'vendors'
              : type === 'Edit Load'
                ? 'loads'
                : type === 'Edit Driver'
                  ? 'drivers'
                  : type === 'Edit Truck'
                    ? 'trucks'
                    : type === 'Edit Trailer'
                      ? 'trailers'
                      : type === 'Edit Invoice'
                        ? 'invoices'
                        : '';
      if (detail && context) await repository.detail(detail, context);
      const current = this.active.current();
      if (
        context &&
        current &&
        current !== repository &&
        !detail &&
        current
          .all<ApiRecord>(collectionKey(current.resource()))
          .some((row) => row['id'] === context)
      )
        await repository.detail(current.resource(), context);
    } catch (error) {
      this.notify((error as Error).message, 'Could not open form', 'error');
      return;
    } finally {
      this.preparing.set(false);
    }
    this.afterSave = null;
    this.dirtyCheck = null;
    this.values = {};
    this.title.set(type === 'Assign to Trip' ? 'Dispatch Load' : type);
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
}
