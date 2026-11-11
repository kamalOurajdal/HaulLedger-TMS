import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { TableAction } from '../../shared/components/data-table';
import { Driver } from './drivers.models';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class DriversActions {
  readonly driversTableActions: TableAction<Driver>[] = [
    {
      icon: 'pi pi-upload',
      tooltip: 'Upload document',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      onClick: () => this.commands.uploadDocument(),
    },
    {
      icon: 'pi pi-gauge',
      tooltip: 'Add Expense',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Add Expense', row.id, { driverId: row.id }),
    },
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/drivers', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Driver', row.id),
    },
    {
      icon: 'pi pi-wallet',
      tooltip: 'Create settlement',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Create Settlement', row.id, { driverId: row.id }),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      visible: (row) => ['ACTIVE'].includes(row.status),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.DRIVERS,
          row,
          row.firstName + ' ' + row.lastName,
          RecordAction.DEACTIVATE,
        ),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => ['INACTIVE', 'ON_LEAVE'].includes(row.status),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.DRIVERS,
          row,
          row.firstName + ' ' + row.lastName,
          RecordAction.ACTIVATE,
        ),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.DRIVERS,
          row,
          row.firstName + ' ' + row.lastName,
          RecordAction.DELETE,
        ),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);
}
