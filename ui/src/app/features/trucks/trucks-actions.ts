import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES, DISPATCH_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { ExpenseForm } from '../expenses/expense-form/expense-form';
import { FuelForm } from '../fuel/fuel-form/fuel-form';
import { MaintenanceForm } from '../maintenance/maintenance-form/maintenance-form';
import { TruckForm } from './truck-form/truck-form';
import { Truck } from './trucks.models';
import { TrucksService } from './trucks.service';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class TrucksActions {
  readonly trucksTableActions: TableAction<Truck>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/trucks', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: DISPATCH_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(TruckForm, {
          header: 'Edit Truck',
          data: { mode: FormMode.Edit, recordId: row.id },
        }),
    },
    {
      icon: 'pi pi-gauge',
      tooltip: 'Add fuel',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(FuelForm, {
          header: 'Add Fuel',
          data: { mode: FormMode.Create, values: { truckId: row.id } },
        }),
    },
    {
      icon: 'pi pi-plus',
      tooltip: 'Add expense',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(ExpenseForm, {
          header: 'Add Expense',
          data: { mode: FormMode.Create, values: { truckId: row.id } },
        }),
    },
    {
      icon: 'pi pi-wrench',
      tooltip: 'Log maintenance',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(MaintenanceForm, {
          header: 'Add Maintenance',
          data: { mode: FormMode.Create, values: { truckId: row.id } },
        }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: DISPATCH_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteTruck(row),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: DISPATCH_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deactivateTruck(row),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: DISPATCH_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.activateTruck(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(TrucksService);

  deleteTruck(row: Truck) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Delete truck?',
        message: 'You are about to delete this truck.',
        effects: [
          'This unused or safely removable truck will be removed from active views.',
          'Existing business relationships and protected history are retained.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete truck',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Truck deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'trucks',
          row.id,
        );
      },
    );
  }

  deactivateTruck(row: Truck) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Deactivate truck?',
        message: 'You are about to deactivate this truck.',
        effects: [
          'This truck will be excluded from new assignments and selections.',
          'Existing trips, costs, invoices, and driver obligations remain unchanged.',
        ],
        warning: 'Existing history is retained.',
        acceptLabel: 'Deactivate truck',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        await this.commands.mutate(this.resourceData.deactivate(row.id), 'Truck deactivated.');
      },
    );
  }

  activateTruck(row: Truck) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Reactivate truck?',
        message: 'You are about to reactivate this truck.',
        effects: ['This truck will be available for new assignments and selections again.'],
        warning: '',
        acceptLabel: 'Reactivate truck',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        await this.commands.mutate(this.resourceData.activate(row.id), 'Truck reactivated.');
      },
    );
  }
}
