import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES, DOCUMENT_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { FuelTransaction } from './fuel.models';
import { FuelService } from './fuel.service';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class FuelActions {
  readonly fuelTableActions: TableAction<FuelTransaction>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/fuel', row.id]),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'View expense',
      visible: (row) => !!row.expenseId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/expenses', row.expenseId]),
    },
    {
      icon: 'pi pi-upload',
      tooltip: 'Upload document',
      allowedRoles: DOCUMENT_ROLES,
      visible: (row) => !!row.expenseId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.uploadDocument(),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ACCOUNTING_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteFuel(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(FuelService);

  deleteFuel(row: FuelTransaction) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirmFor(
      {
        header: 'Delete fuel purchase?',
        message: 'You are about to delete this fuel purchase.',
        effects: [
          'The fuel purchase and its linked expense will be removed together.',
          'They will no longer count in totals. Receipts and audit history are preserved.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete fuel purchase',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Fuel purchase deleted.');
        await navigateAfterDeletion(this.actionRouter, this.permissions, companyId, 'fuel', row.id);
      },
    );
  }
}
