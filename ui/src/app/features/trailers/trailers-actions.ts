import { FormMode } from '../../shared/forms/form-dialog-data';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES, DISPATCH_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { Trailer } from './trailers.models';
import { TrailersService } from './trailers.service';
import { MaintenanceForm } from '../maintenance/maintenance-form/maintenance-form';
import { TrailerForm } from './trailer-form/trailer-form';
import { ExpenseForm } from '../expenses/expense-form/expense-form';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class TrailersActions {
  readonly trailersTableActions: TableAction<Trailer>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/trailers', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: DISPATCH_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(TrailerForm, {
          header: 'Edit Trailer',
          data: { mode: FormMode.Edit, recordId: row.id },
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
          data: { mode: FormMode.Create, values: { trailerId: row.id } },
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
          data: { mode: FormMode.Create, values: { trailerId: row.id } },
        }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: DISPATCH_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteTrailer(row),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: DISPATCH_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deactivateTrailer(row),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: DISPATCH_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.activateTrailer(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(TrailersService);

  deleteTrailer(row: Trailer) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Delete trailer?',
        message: 'You are about to delete this trailer.',
        effects: [
          'This unused or safely removable trailer will be removed from active views.',
          'Existing business relationships and protected history are retained.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete trailer',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Trailer deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'trailers',
          row.id,
        );
      },
    );
  }

  deactivateTrailer(row: Trailer) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Deactivate trailer?',
        message: 'You are about to deactivate this trailer.',
        effects: [
          'This trailer will be excluded from new assignments and selections.',
          'Existing trips, costs, invoices, and driver obligations remain unchanged.',
        ],
        warning: 'Existing history is retained.',
        acceptLabel: 'Deactivate trailer',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        await this.commands.mutate(this.resourceData.deactivate(row.id), 'Trailer deactivated.');
      },
    );
  }

  activateTrailer(row: Trailer) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Reactivate trailer?',
        message: 'You are about to reactivate this trailer.',
        effects: ['This trailer will be available for new assignments and selections again.'],
        warning: '',
        acceptLabel: 'Reactivate trailer',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        await this.commands.mutate(this.resourceData.activate(row.id), 'Trailer reactivated.');
      },
    );
  }
}
