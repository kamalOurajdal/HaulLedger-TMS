import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES, DISPATCH_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService, FormMode } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { canInvoiceLoad, canRemoveLoad } from './load-rules';
import { Load, LoadStatus } from './loads.models';
import { LoadsService } from './loads.service';
import { InvoiceEditor } from '../invoices/invoice-editor/invoice-editor';
import { DispatchLoad } from './dispatch-load/dispatch-load';
import { LoadForm } from './load-form/load-form';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class LoadsActions {
  readonly loadsTableActions: TableAction<Load>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/loads', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit load',
      allowedRoles: DISPATCH_ROLES,
      visible: (load: Load) =>
        [LoadStatus.DRAFT, LoadStatus.AVAILABLE, LoadStatus.DISPATCHED].includes(load.status),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(LoadForm, {
          header: 'Edit load',
          inputValues: {
            data: row,
            mode: FormMode.Edit,
          },
        }),
    },
    {
      icon: 'pi pi-send',
      tooltip: 'Dispatch',
      allowedRoles: DISPATCH_ROLES,
      visible: (load: Load) => [LoadStatus.DRAFT, LoadStatus.AVAILABLE].includes(load.status),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(DispatchLoad, {
          header: 'Dispatch Load',
          data: { context: row.id },
        }),
    },
    {
      icon: 'pi pi-times',
      tooltip: 'Remove from trip',
      allowedRoles: DISPATCH_ROLES,
      visible: (row) => row.status === LoadStatus.DISPATCHED,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.removeLoad(row),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'Create invoice',
      allowedRoles: ACCOUNTING_ROLES,
      visible: (row) => canInvoiceLoad(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(InvoiceEditor, {
          header: 'Create Invoice',
          data: {
            context: row.id,
            values: { customerId: row.customerId, loadId: row.id },
          },
        }),
    },
    {
      icon: 'pi pi-copy',
      tooltip: 'Duplicate load',
      allowedRoles: DISPATCH_ROLES,
      visible: (row) => !row.deletedAt,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(LoadForm, {
          header: 'Duplicate load',
          inputValues: {
            data: row,
            mode: FormMode.Duplicate,
          },
        }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: DISPATCH_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteLoad(row),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Cancel',
      allowedRoles: DISPATCH_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.cancelLoad(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);
  removeLoad(load: Load) {
    const tripId = load.assignment?.tripId;
    if (!this.permissions.hasAccess(DISPATCH_ROLES) || !tripId || !canRemoveLoad(load)) return;
    this.commands.confirm(
      `Remove ${load.loadNumber} from its trip? The load will become available for dispatch again.`,
      () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES) || !canRemoveLoad(load)) return;
        return this.commands.mutate(
          this.resourceData.removeFromTrip(load.id, tripId),
          'Load removed from trip.',
        );
      },
    );
  }

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(LoadsService);

  deleteLoad(row: Load) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Delete load?',
        message: 'You are about to delete this load.',
        effects: [
          'This unused or safely removable load will be removed from active views.',
          'Protected operational and financial history and business relationships are retained.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete load',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Load deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'loads',
          row.id,
        );
      },
    );
  }

  cancelLoad(row: Load) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Cancel load?',
        message: 'You are about to cancel this load.',
        effects: [
          'The load will be cancelled without cancelling its trip.',
          'Its operational and financial history will be retained.',
        ],
        warning: 'This load will no longer be available for dispatch.',
        acceptLabel: 'Cancel load',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        await this.commands.mutate(this.resourceData.cancel(row.id), 'Load cancelled.');
      },
    );
  }
}
