import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { DriverSettlement } from './settlements.models';
import { SettlementsService } from './settlements.service';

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
      allowedRoles: ACCOUNTING_ROLES,
      visible: (row) => row.status === 'DRAFT',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.approveSettlement(row),
    },
    {
      icon: 'pi pi-dollar',
      tooltip: 'Mark paid',
      allowedRoles: ACCOUNTING_ROLES,
      visible: (row) => row.status === 'APPROVED',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.paySettlement(row),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ACCOUNTING_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteSettlement(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(SettlementsService);

  deleteSettlement(row: Omit<DriverSettlement, 'driver'>) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirmFor(
      {
        header: 'Delete settlement?',
        message: 'You are about to permanently delete this settlement.',
        effects: [
          'The settlement and all its pay items will be deleted.',
          'Per diems included in this settlement will return to Approved and can be added to another settlement.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete settlement',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Settlement deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'settlements',
          row.id,
        );
      },
    );
  }
  approveSettlement(row: Omit<DriverSettlement, 'driver'>) {
    if (!this.permissions.hasAccess(ACCOUNTING_ROLES) || row.status !== 'DRAFT') return;
    this.commands.confirmFor('Approve this settlement?', () => {
      if (!this.permissions.hasAccess(ACCOUNTING_ROLES) || row.status !== 'DRAFT') return;
      return this.commands.mutate(
        this.resourceData.approveSettlement(row.id),
        'Settlement approved.',
      );
    });
  }
  paySettlement(row: Omit<DriverSettlement, 'driver'>) {
    if (!this.permissions.hasAccess(ACCOUNTING_ROLES) || row.status !== 'APPROVED') return;
    this.commands.confirmFor('Mark this settlement paid? No funds will be transferred.', () => {
      if (!this.permissions.hasAccess(ACCOUNTING_ROLES) || row.status !== 'APPROVED') return;
      return this.commands.mutate(
        this.resourceData.paySettlement(row.id),
        'Settlement and source adjustments marked settled. No funds were transferred.',
      );
    });
  }
}
