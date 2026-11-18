import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES, DISPATCH_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { ExpenseForm } from '../expenses/expense-form/expense-form';
import { InvoiceEditor } from '../invoices/invoice-editor/invoice-editor';
import { DispatchLoad } from './dispatch-load/dispatch-load';
import { LoadForm } from './load-form/load-form';
import { Load, LoadStatus } from './loads.models';
import { LoadsService } from './loads.service';
import { canAssignLoad, canRemoveLoad } from './load-rules';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class LoadsActions {
  readonly loadsTableActions: TableAction<Load>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'Details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/loads', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: DISPATCH_ROLES,
      visible: (load: Load) =>
        [
          LoadStatus.DRAFT,
          LoadStatus.AVAILABLE,
          LoadStatus.DISPATCHED,
          LoadStatus.IN_TRANSIT,
          LoadStatus.PICKED_UP,
          LoadStatus.DELIVERED,
          LoadStatus.CANCELLED,
        ].includes(load.status),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(LoadForm, {
          header: 'Edit load',
          data: { mode: FormMode.Edit, recordId: row.id },
        }),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'Add expense',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(ExpenseForm, {
          header: 'Add Expense',
          data: { mode: FormMode.Create, values: { loadId: row.id } },
        }),
    },
    // mark as delivered
    {
      icon: 'pi pi-check',
      tooltip: 'Mark as delivered',
      allowedRoles: DISPATCH_ROLES,
      visible: (load: Load) => [LoadStatus.IN_TRANSIT].includes(load.status),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.markAsDelivered(row),
    },
    {
      icon: 'pi pi-send',
      tooltip: 'Dispatch',
      allowedRoles: DISPATCH_ROLES,
      visible: canAssignLoad,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(DispatchLoad, { header: 'Dispatch Load', data: { loadId: row.id } }),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'Create invoice',
      allowedRoles: ACCOUNTING_ROLES,
      visible: (load: Load) => load.status === LoadStatus.DELIVERED,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(InvoiceEditor, {
          header: 'Create Invoice',
          data: { mode: FormMode.Create, values: { customerId: row.customerId, loadId: row.id } },
        }),
    },
    {
      icon: 'pi pi-copy',
      tooltip: 'Duplicate',
      allowedRoles: DISPATCH_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(LoadForm, {
          header: 'Duplicate load',
          data: { mode: FormMode.Duplicate, recordId: row.id },
        }),
    },
    {
      icon: 'pi pi-times',
      tooltip: 'Remove from trip',
      allowedRoles: DISPATCH_ROLES,
      visible: canRemoveLoad,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.removeLoad(row),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Cancel',
      allowedRoles: DISPATCH_ROLES,
      severity: 'danger',
      visible: (load: Load) => ![LoadStatus.CANCELLED].includes(load.status),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.cancelLoad(row),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: DISPATCH_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteLoad(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);
  removeLoad(load: Load) {
    const tripId = load.assignment?.tripId;
    if (!tripId || !canRemoveLoad(load) || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Remove load from trip?',
        message: `Remove ${load.loadNumber} from its trip?`,
        effects: [
          'Eligible unsettled load earnings will be removed. Invoice, settlement, or protected compensation records may block removal.',
          'The load becomes available. A load still assigned to another trip keeps its current status.',
          'The trip status, actual dates, and odometer readings are preserved.',
        ],
        acceptLabel: 'Remove load',
      },
      () => {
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
    if (!row.id) return;
    this.commands.confirm(
      {
        header: 'Delete load?',
        message:
          'Delete this load and clean up its eligible generated earnings and trip assignments.',
        effects: [
          'The load will be permanently deleted.',
          'Exclusively owned documents follow the retention policy: protected evidence is archived; other documents are soft-deleted.',
          'Documents also attached to a trip or an expense will stay, but will no longer be linked to this load.',
          'Retained invoices, settlements, or protected earnings prevent deletion. The server will explain any dependencies.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete load',
      },

      async () => {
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
    if (!row.id) return;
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
        await this.commands.mutate(this.resourceData.cancel(row.id), 'Load cancelled.');
      },
    );
  }

  markAsDelivered(load: Load) {
    if (!load.id) return;
    this.commands.confirm(`Mark ${load.loadNumber} as delivered?`, () => {
      return this.commands.mutate(
        this.resourceData.update(load.id, LoadStatus.DELIVERED, load.assignment?.tripId),
        'Load marked as delivered.',
      );
    });
  }
}
