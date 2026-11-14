import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { VendorForm } from './vendor-form/vendor-form';
import { Vendor } from './vendors.models';
import { VendorsService } from './vendors.service';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class VendorsActions {
  readonly vendorsTableActions: TableAction<Vendor>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/vendors', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(VendorForm, {
          header: 'Edit Vendor',
          data: { mode: FormMode.Edit, recordId: row.id },
        }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ACCOUNTING_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteVendor(row),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deactivateVendor(row),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.activateVendor(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(VendorsService);

  deleteVendor(row: Vendor) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Delete vendor?',
        message: 'You are about to delete this vendor.',
        effects: [
          'This unused or safely removable vendor will be removed from active views.',
          'Existing business relationships and protected history are retained.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete vendor',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Vendor deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'vendors',
          row.id,
        );
      },
    );
  }

  deactivateVendor(row: Vendor) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Deactivate vendor?',
        message: 'You are about to deactivate this vendor.',
        effects: [
          'This vendor will be excluded from new assignments and selections.',
          'Existing trips, costs, invoices, and driver obligations remain unchanged.',
        ],
        warning: 'Existing history is retained.',
        acceptLabel: 'Deactivate vendor',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        await this.commands.mutate(this.resourceData.deactivate(row.id), 'Vendor deactivated.');
      },
    );
  }

  activateVendor(row: Vendor) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Reactivate vendor?',
        message: 'You are about to reactivate this vendor.',
        effects: ['This vendor will be available for new assignments and selections again.'],
        warning: '',
        acceptLabel: 'Reactivate vendor',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        await this.commands.mutate(this.resourceData.activate(row.id), 'Vendor reactivated.');
      },
    );
  }
  saveNotes(id: string, notes: string) {
    if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    return this.commands.run(() =>
      this.commands.mutate(this.resourceData.saveVendorNotes(id, notes), 'Vendor notes saved.'),
    );
  }
}
