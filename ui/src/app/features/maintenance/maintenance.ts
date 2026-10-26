import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { Column, DataTable } from '../../shared/components/data-table';
import { SHARED } from '../../shared/components/ui';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { MaintenanceService } from './maintenance.service';

import { ActionsService } from '../../core/services/actions.service';
import { maintenanceColumns } from '../../shared/components/domain-columns';
import { maintenanceRow } from '../../shared/utils/view-rows';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: MaintenanceService }],
  selector: 'app-maintenance',
  imports: [CommonModule, FormsModule, ButtonModule, ...SHARED, DataTable],
  templateUrl: './maintenance.html',
})
export class MaintenancePage {
  data = inject(MaintenanceService);
  a = inject(ActionsService);
  history = computed(() => this.data.maintenance().map((m) => maintenanceRow(this.data, m)));
  schedule = computed(() =>
    this.data.schedules().map((s) => ({
      ...s,
      equipment: s.truckId
        ? this.data.label(s.truckId, 'truck')
        : this.data.label(s.trailerId, 'trailer'),
      due: s.nextDueDate || Number(s.nextDueMileage ?? 0).toLocaleString() + ' mi',
    })),
  );
  cost = computed(() => this.data.maintenance().reduce((sum, m) => sum + Number(m.cost), 0));
  due = computed(
    () =>
      this.data
        .schedules()
        .filter(
          (s) =>
            s.status === 'ACTIVE' &&
            ((s.nextDueDate && Date.parse(s.nextDueDate) <= Date.now()) ||
              (s.nextDueMileage &&
                Number(this.data.trucks().find((t) => t.id === s.truckId)?.odometer ?? 0) >=
                  Number(s.nextDueMileage))),
        ).length,
  );
  historyColumns = maintenanceColumns;
  scheduleColumns: Column[] = [
    { field: 'equipment', label: 'Equipment' },
    { field: 'serviceType', label: 'Service' },
    { field: 'due', label: 'Next due' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  log(row: any) {
    this.a.open('Add Maintenance', row.truckId || row.trailerId);
  }
}
