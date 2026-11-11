import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { AppRessource, ASSET_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { TableAction } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { HasAccessPipe } from '../../shared/pipes/has-access.pipe';
import { financialSummary } from '../../shared/utils/financial-summary';
import { recordLabel } from '../../shared/utils/record-label';
import { Truck } from './trucks.models';
import { TrucksService } from './trucks.service';

@Component({
  selector: 'app-trucks',
  imports: [
    HasAccessPipe,
    TooltipModule,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    SelectModule,
    TagModule,
    ...SHARED,
  ],
  templateUrl: './trucks.html',
})
export class Trucks extends ResourcePageBase<
  Truck,
  ObservableValue<ReturnType<TrucksService['stats']>>
> {
  constructor() {
    super(AppRessource.TRUCKS, inject(TrucksService));
  }

  protected override additionalFilters() {
    return {
      status:
        this.status() === 'ACTIVE_FLEET'
          ? undefined
          : this.status()?.toUpperCase().replaceAll(' ', '_'),
      purpose: this.status() === 'ACTIVE_FLEET' ? 'active' : undefined,
    };
  }

  readonly recordLabel = recordLabel;
  status = signal('ACTIVE_FLEET');
  statuses = [{ label: 'Active fleet', value: 'ACTIVE_FLEET' }, ...ASSET_STATUSES];
  filtered = computed(() =>
    this.rows().map((truck) => ({ ...truck, finance: financialSummary(truck.financials) })),
  );

  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  readonly trucksTableActions: TableAction<Truck>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/trucks', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Truck', row.id),
    },
    {
      icon: 'pi pi-gauge',
      tooltip: 'Add fuel',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Add Fuel', row.id, { truckId: row.id }),
    },
    {
      icon: 'pi pi-wrench',
      tooltip: 'Log maintenance',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Add Maintenance', row.id, { truckId: row.id }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.TRUCKS, row, row.unitNumber, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.TRUCKS, row, row.unitNumber, RecordAction.DEACTIVATE),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.TRUCKS, row, row.unitNumber, RecordAction.ACTIVATE),
    },
  ];
}
