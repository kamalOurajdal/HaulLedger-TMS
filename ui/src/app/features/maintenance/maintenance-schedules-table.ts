import { InputTextModule } from 'primeng/inputtext';
import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { Column, DataTable, TableAction } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { recordLabel } from '../../shared/utils/record-label';
import { MaintenanceSchedule } from './maintenance.models';
import { MaintenanceService } from './maintenance.service';
import { repeatLabel } from './schedule-fields/schedule-fields';

@Component({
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
  readonly maintenanceSchedulesTableActions: TableAction<MaintenanceSchedule>[] = [
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit schedule',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Maintenance Schedule', row.id),
    },
    {
      icon: 'pi pi-wrench',
      tooltip: 'Log service',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'ACTIVE',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Add Maintenance', row.id, { scheduleId: row.id }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.MAINTENANCE_SCHEDULES,
          row,
          'MaintenanceSchedule',
          RecordAction.DELETE,
        ),
    },
  ];
}
