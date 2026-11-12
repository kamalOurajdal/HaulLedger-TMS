import { FormMode } from '../../shared/forms/form-dialog-data';
import { MaintenanceScheduleForm } from './maintenance-schedule-form/maintenance-schedule-form';
import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { Column, DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { recordLabel } from '../../shared/utils/record-label';
import { MaintenanceSchedulesActions } from './maintenance-schedules-actions';
import { MaintenanceSchedule } from './maintenance.models';
import { MaintenanceService } from './maintenance.service';
import { repeatLabel } from './schedule-fields/schedule-fields';

@Component({
  providers: [MaintenanceSchedulesActions],
  selector: 'app-maintenance-schedules-table',
  imports: [
    InputTextModule,
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './maintenance-schedules-table.html',
})
export class MaintenanceSchedulesTable extends ResourceTableBase<MaintenanceSchedule> {
  readonly MaintenanceScheduleForm = MaintenanceScheduleForm;
  readonly FormMode = FormMode;
  constructor() {
    const injectService = inject(MaintenanceService);
    super(AppRessource.MAINTENANCE_SCHEDULES, { list: (query) => injectService.schedules(query) });
  }

  readonly recordLabel = recordLabel;
  AppRessource = AppRessource;
  schedule = computed(() =>
    this.rows().map((s) => ({
      ...s,
      equipment: s.truckId ? this.recordLabel(s.truck) : this.recordLabel(s.trailer),
      repeat: repeatLabel(s),
      due:
        [
          s.nextDueMileage == null ? '' : Number(s.nextDueMileage).toLocaleString() + ' mi',
          s.nextDueDate?.slice(0, 10) ?? '',
        ]
          .filter(Boolean)
          .join(' or ') || '—',
    })),
  );
  scheduleColumns: Column[] = [
    { field: 'equipment', label: 'Equipment' },
    { field: 'serviceType', label: 'Service' },
    { field: 'due', label: 'Next due' },
    { field: 'repeat', label: 'Repeats' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  readonly commands = inject(ActionsService);
  readonly rowActions = inject(MaintenanceSchedulesActions);
  readonly maintenanceSchedulesTableActions = this.rowActions.maintenanceSchedulesTableActions;
}
