import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { DataTable, TableAction } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { FuelTransaction } from './fuel.models';
import { FuelService } from './fuel.service';

@Component({
  selector: 'app-fuel',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './fuel.html',
})
export class Fuel extends ResourcePageBase<
  FuelTransaction,
  ObservableValue<ReturnType<FuelService['stats']>>
> {
  constructor() {
    super(AppRessource.FUEL, inject(FuelService));
  }

  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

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
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      visible: (row) => !!row.expenseId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.uploadDocument(),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.FUEL, row, 'FuelTransaction', RecordAction.DELETE),
    },
  ];
}
