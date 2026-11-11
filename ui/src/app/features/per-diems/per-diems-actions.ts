import { inject, Injectable } from '@angular/core';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { TableAction } from '../../shared/components/data-table';
import { PerDiemEntry } from './per-diems.models';
import { PerDiemsService } from './per-diems.service';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class PerDiemsActions {
  readonly perDiemsTableActions: TableAction<PerDiemEntry>[] = [
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'SUGGESTED' && !row.settlementId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Per Diem', row.id),
    },
    {
      icon: 'pi pi-check',
      tooltip: 'Approve',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'SUGGESTED' && !row.settlementId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.confirmFor(
          AppRessource.PER_DIEMS,
          `Approve the per diem for ${row.date.slice(0, 10)}?`,
          () => this.commands.mutate(this.perDiemData.approve([row.id]), 'Per diem approved.'),
        ),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.PER_DIEMS, row, 'PerDiemEntry', RecordAction.DELETE),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly perDiemData = inject(PerDiemsService);
}
