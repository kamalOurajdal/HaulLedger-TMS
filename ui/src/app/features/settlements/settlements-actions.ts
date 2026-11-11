import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ApiClient } from '../../data-access/http/api-client';
import { RecordAction } from '../../domain/models/record-state';
import { TableAction } from '../../shared/components/data-table';
import { DriverSettlement } from './settlements.models';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class SettlementsActions {
  readonly settlementsTableActions: TableAction<Omit<DriverSettlement, 'driver'>>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/settlements', row.id]),
    },
    {
      icon: 'pi pi-check',
      tooltip: 'Approve',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'DRAFT',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.confirmFor(AppRessource.SETTLEMENTS, 'Approve this settlement?', () =>
          this.commands.mutate(
            this.actionApi.post(`settlements/${row.id}/approve`, {}),
            'Settlement approved.',
          ),
        ),
    },
    {
      icon: 'pi pi-dollar',
      tooltip: 'Mark paid',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'APPROVED',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.confirmFor(AppRessource.SETTLEMENTS, 'Mark paid this settlement?', () =>
          this.commands.mutate(
            this.actionApi.post(`settlements/${row.id}/pay`, {
              paidDate: new Date().toISOString(),
            }),
            'Settlement marked paid. No funds were transferred.',
          ),
        ),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.SETTLEMENTS,
          row,
          row.settlementNumber,
          RecordAction.DELETE,
        ),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);
  private readonly actionApi = inject(ApiClient);
}
