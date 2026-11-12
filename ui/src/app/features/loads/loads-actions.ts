import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { TableAction } from '../../shared/components/data-table';
import { canAssignLoad, canEditLoad, canInvoiceLoad, canRemoveLoad } from './load-rules';
import { Load } from './loads.models';
import { LoadsService } from './loads.service';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class LoadsActions {
  api = inject(LoadsService)
  readonly loadsTableActions: TableAction<Load>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/loads', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit load',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canEditLoad(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Load', row.id),
    },
    {
      icon: 'pi pi-send',
      tooltip: 'Assign to trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canAssignLoad(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Dispatch Load', row.id),
    },
    {
      icon: 'pi pi-times',
      tooltip: 'Remove from trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canRemoveLoad(row),
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.removeLoad(row),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'Create invoice',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => canInvoiceLoad(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.open('Create Invoice', row.id, {
          customerId: row.customerId,
          loadId: row.id,
        }),
    },
    {
      icon: 'pi pi-copy',
      tooltip: 'Duplicate load',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => !row.deletedAt,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Duplicate Load', row.id),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.LOADS, row, row.loadNumber, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Cancel',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.LOADS, row, row.loadNumber, RecordAction.CANCEL),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);
  removeLoad(load: Load) {
    const tripId = load.assignment?.tripId;
    if (!tripId || !canRemoveLoad(load)) return;
    this.commands.confirmFor(
      AppRessource.LOADS,
      `Remove ${load.loadNumber} from its trip? The load will become available for dispatch again.`,
      () =>
        this.commands.mutate(
          this.loadData.removeFromTrip(load.id, tripId),
          'Load removed from trip.',
        ),
    );
  }
  private readonly loadData = inject(LoadsService);
}
