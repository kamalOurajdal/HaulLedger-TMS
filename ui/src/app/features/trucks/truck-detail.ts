import {
  tripColumns,
  expenseColumns,
  fuelColumns,
  maintenanceColumns,
} from '../../shared/components/domain-columns';
import { tripRow, fuelRow, maintenanceRow } from '../../shared/utils/view-rows';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { Component, inject, computed } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { SHARED } from '../../shared/components/ui';
import { LoadTable } from '../../shared/components/load-table';
import { DataTable, Column } from '../../shared/components/data-table';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
@Component({
  selector: 'app-truck-detail',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    ...SHARED,
    LoadTable,
    DataTable,
  ],
  templateUrl: './truck-detail.html',
})
export class TruckDetail {
  activeTrailerForTruck(id: string) {
    return this.data
      .trips()
      .find((t) => t.truckId === id && ['DISPATCHED', 'IN_PROGRESS'].includes(t.status))?.trailerId;
  }
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  router = inject(Router);
  route = inject(ActivatedRoute);
  params = toSignal(this.route.paramMap);
  truck = computed(() => this.data.trucks().find((t) => t.id === this.params()?.get('id')));
  loads = computed(() =>
    this.data.loads().filter((load) => this.data.loadTrip(load.id)?.truckId === this.truck()?.id),
  );
  expenses = computed(() => this.data.expenses().filter((e) => e.truck === this.truck()?.name));
  fuel = computed(() =>
    this.data
      .fuels()
      .filter((f) => f.truckId === this.truck()?.id)
      .map((f) => fuelRow(this.data, f)),
  );
  maintenance = computed(() =>
    this.data
      .maintenance()
      .filter((e) => e.truckId === this.truck()?.id)
      .map((m) => maintenanceRow(this.data, m)),
  );
  documents = computed(() => this.data.documents().filter((e) => e.truck === this.truck()?.name));
  trips = computed(() =>
    this.data
      .trips()
      .filter((t) => t.truckId === this.truck()?.id)
      .map((t) => tripRow(this.data, t)),
  );
  finance = computed(() => this.data.entityFinance('truck', this.truck()?.id ?? ''));
  tripColumns = tripColumns;
  expenseColumns = expenseColumns;
  fuelColumns = fuelColumns;
  maintenanceColumns = maintenanceColumns;
  documentColumns: Column[] = [
    { field: 'name', label: 'Document' },
    { field: 'type', label: 'Type' },
    { field: 'load', label: 'Load', type: 'load' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  reviewDocuments() {
    this.router.navigate(['/documents']);
  }
}
