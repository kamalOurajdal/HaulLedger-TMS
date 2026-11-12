import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { ExpenseCategory } from './expense-categories.models';
import { ExpenseCategoriesService } from './expense-categories.service';

@Injectable()
export class ExpenseCategoriesActions {
  readonly expenseCategoriesTableActions: TableAction<ExpenseCategory>[] = [
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ACCOUNTING_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteCategory(row),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deactivateCategory(row),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.activateCategory(row),
    },
  ];
  readonly commands = inject(ActionsService);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(ExpenseCategoriesService);
  private readonly actionRouter = inject(Router);

  deleteCategory(row: ExpenseCategory) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirmFor(
      {
        header: 'Delete expense category?',
        message: 'You are about to delete this expense category.',
        effects: [
          'This unused or safely removable expense category will be removed from active views.',
          'Existing business relationships and protected history are retained.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete expense category',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Expense category deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'expense-categories',
          row.id,
        );
      },
    );
  }

  deactivateCategory(row: ExpenseCategory) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirmFor(
      {
        header: 'Deactivate expense category?',
        message: 'You are about to deactivate this expense category.',
        effects: [
          'This expense category will be excluded from new assignments and selections.',
          'Existing trips, costs, invoices, and driver obligations remain unchanged.',
        ],
        warning: 'Existing history is retained.',
        acceptLabel: 'Deactivate expense category',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        await this.commands.mutate(
          this.resourceData.deactivate(row.id),
          'Expense category deactivated.',
        );
      },
    );
  }

  activateCategory(row: ExpenseCategory) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirmFor(
      {
        header: 'Reactivate expense category?',
        message: 'You are about to reactivate this expense category.',
        effects: [
          'This expense category will be available for new assignments and selections again.',
        ],
        warning: '',
        acceptLabel: 'Reactivate expense category',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        await this.commands.mutate(
          this.resourceData.activate(row.id),
          'Expense category reactivated.',
        );
      },
    );
  }
  moveCategory(category: ExpenseCategory, delta: number, rows: ExpenseCategory[]) {
    if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    const siblings = rows
      .filter((row) => row.parentId === category.parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const target = siblings[siblings.findIndex((row) => row.id === category.id) + delta];
    if (!target) return;
    return this.commands.run(() =>
      this.commands.mutate(
        this.resourceData.reorder(
          rows.map((row) =>
            row.id === category.id ? target.id : row.id === target.id ? category.id : row.id,
          ),
        ),
        'Category order updated.',
      ),
    );
  }
}
