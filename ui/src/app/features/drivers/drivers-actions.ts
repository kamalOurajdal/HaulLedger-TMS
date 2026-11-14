import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import {
  ACCOUNTING_ROLES,
  DISPATCH_ROLES,
  DOCUMENT_ROLES,
} from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { ExpenseForm } from '../expenses/expense-form/expense-form';
import { SettlementForm } from '../settlements/settlement-form/settlement-form';
import { DriverForm } from './driver-form/driver-form';
import { Driver } from './drivers.models';
import { DriversService } from './drivers.service';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class DriversActions {
  readonly driversTableActions: TableAction<Driver>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/drivers', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: DISPATCH_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(DriverForm, {
          header: 'Edit Driver',
          data: { mode: FormMode.Edit, recordId: row.id },
        }),
    },
    {
      icon: 'pi pi-upload',
      tooltip: 'Upload document',
      allowedRoles: DOCUMENT_ROLES,
      onClick: () => this.commands.uploadDocument(),
    },
    {
      icon: 'pi pi-gauge',
      tooltip: 'Add Expense',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(ExpenseForm, {
          header: 'Add Expense',
          data: { mode: FormMode.Create, values: { driverId: row.id } },
        }),
    },
    {
      icon: 'pi pi-wallet',
      tooltip: 'Create settlement',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(SettlementForm, {
          header: 'Create Settlement',
          data: { mode: FormMode.Create, values: { driverId: row.id } },
        }),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: DISPATCH_ROLES,
      disabled: () => this.commands.actionBusy(),
      visible: (row) => ['ACTIVE'].includes(row.status),
      onClick: (row) => this.deactivateDriver(row),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: DISPATCH_ROLES,
      visible: (row) => ['INACTIVE', 'ON_LEAVE'].includes(row.status),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.activateDriver(row),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: DISPATCH_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteDriver(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(DriversService);

  deactivateDriver(row: Driver) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Deactivate driver?',
        message: 'You are about to deactivate this driver.',
        effects: [
          'This driver will be excluded from new assignments and selections.',
          'Existing trips, costs, invoices, and driver obligations remain unchanged.',
        ],
        warning: 'Existing history is retained.',
        acceptLabel: 'Deactivate driver',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        await this.commands.mutate(this.resourceData.deactivate(row.id), 'Driver deactivated.');
      },
    );
  }

  activateDriver(row: Driver) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Reactivate driver?',
        message: 'You are about to reactivate this driver.',
        effects: ['This driver will be available for new assignments and selections again.'],
        warning: '',
        acceptLabel: 'Reactivate driver',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        await this.commands.mutate(this.resourceData.activate(row.id), 'Driver reactivated.');
      },
    );
  }

  deleteDriver(row: Driver) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Delete driver?',
        message: 'You are about to delete this driver.',
        effects: [
          'This unused or safely removable driver will be removed from active views.',
          'Existing business relationships and protected history are retained.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete driver',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Driver deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'drivers',
          row.id,
        );
      },
    );
  }
}
