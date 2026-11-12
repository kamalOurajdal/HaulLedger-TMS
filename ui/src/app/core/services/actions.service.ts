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

export enum FormMode {
  Create = 'create',
  Edit = 'edit',
  Duplicate = 'duplicate',
}

@Injectable({ providedIn: 'root' })
export class ActionsService {
  private messages = inject(MessageService);
  private confirmations = inject(ConfirmationService);
  private dialogService = inject(DialogService, { optional: true });
  private activeDialog: DynamicDialogRef | null = null;
  readonly saved = new Subject<void>();
  readonly dialogOpen = signal(false);

  dirtyCheck: (() => boolean) | null = null;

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
    this.activeDialog?.close();
    this.activeDialog = null;
    this.dialogOpen.set(false);
    this.dirtyCheck = null;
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

  /** Compatibility entry point for templates not yet carrying a component reference. */
  async open(type: string, context = '', values: Record<string, string | number | boolean> = {}) {
    const component = await this.formComponent(type);
    return this.show(component, {
      header: type,
      data: { context, values },
    });
  }

  private async formComponent(type: string): Promise<Type<unknown>> {
    switch (type) {
      case 'New Load':
      case 'Edit Load':
      case 'Duplicate Load':
        return (await import('../../features/loads/load-form/load-form')).LoadForm;
      case 'Add Driver':
      case 'Edit Driver':
        return (await import('../../features/drivers/driver-form/driver-form')).DriverForm;
      case 'Dispatch Load':
        return (await import('../../features/loads/dispatch-load/dispatch-load')).DispatchLoad;
      case 'New Trip':
      case 'Edit Trip':
        return (await import('../../features/trips/trip-form/trip-form')).TripForm;
      case 'Create Invoice':
      case 'Edit Invoice':
        return (await import('../../features/invoices/invoice-editor/invoice-editor'))
          .InvoiceEditor;
      case 'Create Settlement':
        return (await import('../../features/settlements/settlement-form/settlement-form'))
          .SettlementForm;
      case 'Add Truck':
      case 'Edit Truck':
        return (await import('../../features/trucks/truck-form/truck-form')).TruckForm;
      case 'Add Trailer':
      case 'Edit Trailer':
        return (await import('../../features/trailers/trailer-form/trailer-form')).TrailerForm;
      case 'Add Customer':
      case 'Edit Customer':
        return (await import('../../features/customers/customer-form/customer-form')).CustomerForm;
      case 'Add Vendor':
      case 'Edit Vendor':
        return (await import('../../features/vendors/vendor-form/vendor-form')).VendorForm;
      case 'Record Payment':
        return (await import('../../features/payments/payment-form/payment-form')).PaymentForm;
      case 'Assign Existing Load':
      case 'Assign Load':
        return (await import('../../features/loads/assign-load/assign-load')).AssignLoadForm;
      case 'Upload Document':
        return (await import('../../features/documents/document-form/document-form')).DocumentForm;
      case 'Add Fuel':
        return (await import('../../features/fuel/fuel-form/fuel-form')).FuelForm;
      case 'Edit Maintenance':
      case 'Add Maintenance':
      case 'Add Maintenance Record':
        return (await import('../../features/maintenance/maintenance-form/maintenance-form'))
          .MaintenanceForm;
      case 'Add Maintenance Schedule':
      case 'Edit Maintenance Schedule':
      case 'Edit Schedule':
      case 'New Schedule':
        return (
          await import('../../features/maintenance/maintenance-schedule-form/maintenance-schedule-form')
        ).MaintenanceScheduleForm;
      case 'Add Per Diem':
      case 'Edit Per Diem':
        return (await import('../../features/per-diems/per-diem-form/per-diem-form')).PerDiemForm;
      case 'Add Expense':
        return (await import('../../features/expenses/expense-form/expense-form')).ExpenseForm;
      default:
        throw new Error(`Unknown form action: ${type}`);
    }
  }

  show(component: Type<unknown>, config: DynamicDialogConfig = {}): DynamicDialogRef | null {
    this.dirtyCheck = null;

    if (!this.dialogService) return null;

    const ref = this.dialogService.open(component, {
      modal: true,
      width: '50vw',
      closable: true,
      contentStyle: { overflow: 'auto' },
      breakpoints: {
        '960px': '75vw',
        '640px': '90vw',
      },
      ...config,
    });
    if (ref) {
      this.activeDialog = ref;
      this.dialogOpen.set(true);

      ref.onClose.subscribe(() => {
        if (this.activeDialog === ref) {
          this.activeDialog = null;
          this.dialogOpen.set(false);
          this.dirtyCheck = null;
        }
      });
    }

    return ref;
  }

  close() {
    if (this.dirtyCheck?.())
      this.confirm('Discard unsaved changes?', () => {
        this.closeDialog();
      });
    else this.closeDialog();
  }

  private closeDialog() {
    this.dirtyCheck = null;
    this.dialogOpen.set(false);
    const ref = this.activeDialog;
    this.activeDialog = null;
    ref?.close();
  }

  async finish(message: string) {
    this.dirtyCheck = null;

    this.closeDialog();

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
