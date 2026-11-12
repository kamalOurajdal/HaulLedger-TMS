import { FormMode } from '../../shared/forms/form-dialog-data';
import { MaintenanceForm } from './maintenance-form/maintenance-form';
import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { AppRessource } from '../../core/config/domain-options';
import { ResourceStatisticsBase } from '../../shared/components/base/resource-statistics.base';
import { SHARED } from '../../shared/components/ui';
import { MaintenanceService } from './maintenance.service';

import { ObservableValue } from '../../shared/components/base/resource-page.base';
import { MaintenanceSchedulesTable } from './maintenance-schedules-table';
import { MaintenanceTable } from './maintenance-table';
@Component({
  selector: 'app-maintenance',
  imports: [CommonModule, ButtonModule, ...SHARED, MaintenanceTable, MaintenanceSchedulesTable],
  templateUrl: './maintenance.html',
})
export class MaintenancePage extends ResourceStatisticsBase<
  ObservableValue<ReturnType<MaintenanceService['stats']>>
> {
  readonly MaintenanceForm = MaintenanceForm;
  readonly FormMode = FormMode;
  constructor() {
    super(AppRessource.MAINTENANCE, inject(MaintenanceService));
  }
}
