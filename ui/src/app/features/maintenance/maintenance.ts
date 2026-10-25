import { ButtonModule } from 'primeng/button';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Component, inject, computed, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SHARED } from '../../shared/components/ui';
import { DataTable, Column } from '../../shared/components/data-table';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
import { RelationshipStrip } from '../../shared/components/relationship-strip';
import {
  expenseColumns,
  fuelColumns,
  invoiceColumns,
  documentColumns,
} from '../../shared/components/domain-columns';
import { fuelRow, invoiceRow } from '../../shared/utils/view-rows';
import { maintenanceColumns } from '../../shared/components/domain-columns';
import { maintenanceRow } from '../../shared/utils/view-rows';
@Component({
  selector: 'app-maintenance',
  imports: [CommonModule, FormsModule, ButtonModule, ...SHARED, DataTable],
  templateUrl: './maintenance.html',
})
export class MaintenancePage {
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  history = computed(() => this.data.maintenance().map((m) => maintenanceRow(this.data, m)));
  schedule = computed(() =>
    this.data.schedules().map((s) => ({
      ...s,
      equipment: s.truckId
        ? this.data.label(s.truckId, 'truck')
        : this.data.label(s.trailerId, 'trailer'),
      due: s.nextDueDate || (s.nextDueMiles || 0).toLocaleString() + ' mi',
    })),
  );
  cost = computed(() =>
    this.data
      .maintenance()
      .reduce(
        (s, m) => s + (this.data.expenses().find((e) => e.id === m.expenseId)?.amount || 0),
        0,
      ),
  );
  due = computed(
    () =>
      this.data.schedules().filter((s) => s.status === 'Due Soon' || s.status === 'Overdue').length,
  );
  historyColumns = maintenanceColumns;
  scheduleColumns: Column[] = [
    { field: 'equipment', label: 'Equipment' },
    { field: 'serviceType', label: 'Service' },
    { field: 'lastServiceDate', label: 'Last service', type: 'date' },
    { field: 'due', label: 'Next due' },
    { field: 'remaining', label: 'Remaining' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  log(row: any) {
    this.a.open('Add Maintenance', row.truckId || row.trailerId);
  }
}
