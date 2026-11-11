import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { TableAction } from '../../shared/components/data-table';
import { Payment } from './payments.models';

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
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.PAYMENTS, row, 'Payment', RecordAction.DELETE),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);
}
