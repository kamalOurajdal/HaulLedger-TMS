import { FormMode } from '../../shared/forms/form-dialog-data';
import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES, DISPATCH_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { PerDiemEntry } from './per-diems.models';
import { PerDiemsService } from './per-diems.service';
import { PerDiemForm } from './per-diem-form/per-diem-form';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class PerDiemsActions {
  readonly perDiemsTableActions: TableAction<PerDiemEntry>[] = [
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ACCOUNTING_ROLES,
      visible: (row) => row.status === 'SUGGESTED' && !row.settlementId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(PerDiemForm, {
          header: 'Edit Per Diem',
          data: { mode: FormMode.Edit, recordId: row.id },
        }),
    },
    {
      icon: 'pi pi-check',
      tooltip: 'Approve',
      allowedRoles: ACCOUNTING_ROLES,
      visible: (row) => row.status === 'SUGGESTED' && !row.settlementId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.approvePerDiem(row),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ACCOUNTING_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deletePerDiem(row),
    },
  ];
  readonly commands = inject(ActionsService);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(PerDiemsService);
  private readonly actionRouter = inject(Router);

  deletePerDiem(row: PerDiemEntry) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Delete per diem?',
        message: 'You are about to permanently delete this per diem.',
        effects: [
          'The driver\u2019s daily allowance will be deleted.',
          'If it is included in a draft settlement, it will also be removed from that settlement. Its per diem total and net pay will decrease.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete per diem',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Per diem deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'per-diems',
          row.id,
        );
      },
    );
  }
  approvePerDiem(row: PerDiemEntry) {
    if (
      !this.permissions.hasAccess(ACCOUNTING_ROLES) ||
      row.status !== 'SUGGESTED' ||
      row.settlementId
    )
      return;
    this.commands.confirm(`Approve the per diem for ${row.date.slice(0, 10)}?`, () => {
      if (
        !this.permissions.hasAccess(ACCOUNTING_ROLES) ||
        row.status !== 'SUGGESTED' ||
        row.settlementId
      )
        return;
      return this.commands.mutate(this.resourceData.approve([row.id]), 'Per diem approved.');
    });
  }
  readonly commandError = signal('');
  generateForTrip(tripId: string) {
    if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return Promise.resolve(false);
    const companyId = this.permissions.company()?.id;
    this.commandError.set('');
    return this.commands.run(async () => {
      try {
        await this.commands.mutate(
          this.resourceData.generate(tripId, true),
          'Per diem suggestions generated.',
        );
      } catch (error) {
        if (companyId === this.permissions.company()?.id)
          this.commandError.set((error as Error).message);
        throw error;
      }
    });
  }
  saveTripDates(tripId: string, start: string, end: string) {
    if (!this.permissions.hasAccess(DISPATCH_ROLES)) return Promise.resolve(false);
    const companyId = this.permissions.company()?.id;
    this.commandError.set('');
    return this.commands.run(async () => {
      try {
        await this.commands.mutate(
          this.resourceData.actualDates(tripId, start, end),
          'Actual trip dates saved.',
        );
      } catch (error) {
        if (companyId === this.permissions.company()?.id)
          this.commandError.set((error as Error).message);
        throw error;
      }
    });
  }
}
