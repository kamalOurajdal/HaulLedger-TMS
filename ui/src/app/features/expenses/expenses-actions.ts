import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES, DOCUMENT_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { MaintenanceForm } from '../maintenance/maintenance-form/maintenance-form';
import { ExpenseForm } from './expense-form/expense-form';
import { Expense } from './expenses.models';
import { ExpensesService } from './expenses.service';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class ExpensesActions {
  readonly expensesTableActions: TableAction<Expense>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/expenses', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit expense',
      allowedRoles: ACCOUNTING_ROLES,
      visible: (row) => !row.maintenanceRecordId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(ExpenseForm, {
          header: 'Edit Expense',
          data: { mode: FormMode.Edit, recordId: row.id },
        }),
    },
    {
      icon: 'pi pi-wrench',
      tooltip: 'Manage maintenance expenses',
      allowedRoles: ACCOUNTING_ROLES,
      visible: (row) => !!row.maintenanceRecordId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(MaintenanceForm, {
          header: 'Edit Maintenance',
          data: { mode: FormMode.Edit, recordId: row.maintenanceRecordId! },
        }),
    },
    {
      icon: 'pi pi-upload',
      tooltip: 'Upload document',
      allowedRoles: DOCUMENT_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.uploadDocument(),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ACCOUNTING_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteExpense(row),
    },
    {
      icon: 'pi pi-minus-circle',
      tooltip: 'Remove driver adjustment',
      allowedRoles: ACCOUNTING_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.removeDriverAdjustment(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(ExpensesService);

  deleteExpense(row: Expense) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Delete expense?',
        message: 'You are about to delete this expense.',
        effects: [
          ...(row.fuelTransaction_expense?.some((fuel) => !fuel.deletedAt)
            ? ['The linked fuel purchase will also be removed.']
            : []),
          ...[
            'This erroneous expense will be removed from active views and will no longer count in totals.',
            'Receipts and audit history are preserved.',
          ],
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete expense',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Expense deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'expenses',
          row.id,
        );
      },
    );
  }

  removeDriverAdjustment(row: Expense) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Remove driver adjustment from expense?',
        message: 'You are about to remove driver adjustment from this expense.',
        effects: [
          'This unsettled reimbursement or deduction will be removed.',
          'The original business expense remains unchanged.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Remove driver adjustment from expense',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        await this.commands.mutate(
          this.resourceData.removeAdjustment(row.id),
          'Expense adjustment removed.',
        );
      },
    );
  }
}
