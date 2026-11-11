import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ApiClient } from '../../data-access/http/api-client';
import { RecordAction } from '../../domain/models/record-state';
import { TableAction } from '../../shared/components/data-table';
import { Invoice } from './invoices.models';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class InvoicesActions {
  readonly invoicesTableActions: TableAction<Invoice>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/invoices', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'DRAFT',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Invoice', row.id),
    },
    {
      icon: 'pi pi-send',
      tooltip: 'Mark sent',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'DRAFT',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.confirmFor(AppRessource.INVOICES, 'Mark this invoice as sent?', () =>
          this.commands.mutate(
            this.actionApi.post(`invoices/${row.id}/send`, {}),
            'Invoice marked as sent.',
          ),
        ),
    },
    {
      icon: 'pi pi-dollar',
      tooltip: 'Record payment',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => !['DRAFT', 'PAID'].includes(row.status) && Number(row.balance) > 0,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.open('Record Payment', row.id, {
          invoiceId: row.id,
          amount: Number(row.balance),
        }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.INVOICES, row, row.invoiceNumber, RecordAction.DELETE),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);
  private readonly actionApi = inject(ApiClient);
}
