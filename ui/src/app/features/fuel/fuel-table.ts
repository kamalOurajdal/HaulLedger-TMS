import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { FuelActions } from './fuel-actions';
import { FuelTransaction } from './fuel.models';
import { FuelService } from './fuel.service';

@Component({
  providers: [FuelActions],
  selector: 'app-fuel-table',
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
  templateUrl: './fuel-table.html',
})
export class FuelTable extends ResourceTableBase<FuelTransaction> {
  readonly rowActions = inject(FuelActions);
  readonly fuelTableActions = this.rowActions.fuelTableActions;

  constructor() {
    super(AppRessource.FUEL, inject(FuelService));
  }

  readonly commands = inject(ActionsService);
}
