import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { Payment } from './payments.models';
import { PaymentsService } from './payments.service';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class PaymentsActions {
  readonly paymentsTableActions: TableAction<Omit<Payment, 'customer' | 'invoice'>>[] = [
    {
      icon: 'pi pi-user',
      tooltip: 'View customer',
      visible: (row) => !!row.customerId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/customers', row.customerId]),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ACCOUNTING_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deletePayment(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(PaymentsService);

  deletePayment(row: Payment) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirmFor(
      {
        header: 'Delete payment?',
        message: 'You are about to permanently delete this payment.',
        effects: [
          'The payment will be permanently deleted.',
          'The invoice balance, invoice status, and linked load statuses will be recalculated.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete payment',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Payment deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'payments',
          row.id,
        );
      },
    );
  }
}
