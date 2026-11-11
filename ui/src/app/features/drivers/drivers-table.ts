import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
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
import { DriversActions } from './drivers-actions';
import { Driver } from './drivers.models';
import { DriversService } from './drivers.service';

@Component({
  providers: [DriversActions],
  selector: 'app-drivers-table',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './drivers-table.html',
})
export class DriversTable extends ResourceTableBase<Driver> {
  readonly rowActions = inject(DriversActions);
  readonly driversTableActions = this.rowActions.driversTableActions;

  constructor() {
    super(AppRessource.DRIVERS, inject(DriversService));
  }

  readonly commands = inject(ActionsService);
}
