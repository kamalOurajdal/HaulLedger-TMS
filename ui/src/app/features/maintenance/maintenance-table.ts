import { CommonModule } from '@angular/common';
import { Component, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { MaintenanceActions } from './maintenance-actions';
import { MaintenanceDeleteDialog } from './maintenance-delete-dialog';
import { MaintenanceRecord } from './maintenance.models';
import { MaintenanceService } from './maintenance.service';

@Component({
  providers: [MaintenanceActions],
  selector: 'app-maintenance-table',
  imports: [
    MaintenanceDeleteDialog,
    InputTextModule,
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './maintenance-table.html',
})
export class MaintenanceTable extends ResourceTableBase<MaintenanceRecord> {
  readonly rowActions = inject(MaintenanceActions);
  private readonly clearDeletion = effect(() => {
    this.table.query();
    this.rowActions.deletion.set(null);
  });
  readonly maintenanceTableActions = this.rowActions.maintenanceTableActions;

  constructor() {
    const injectService = inject(MaintenanceService);
    super(AppRessource.MAINTENANCE, { list: (query) => injectService.list(query) });
  }

  readonly commands = inject(ActionsService);
}
