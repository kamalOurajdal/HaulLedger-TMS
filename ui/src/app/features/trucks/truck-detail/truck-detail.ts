import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { Column, DataTable } from '../../../shared/components/data-table';
import {
  expenseColumns,
  fuelColumns,
  maintenanceColumns,
  tripColumns,
} from '../../../shared/components/domain-columns';
import { LoadTable } from '../../../shared/components/load-table';
import { SHARED } from '../../../shared/components/ui';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { fuelRow, maintenanceRow, tripRow } from '../../../shared/utils/view-rows';
import { TrucksService } from '../trucks.service';

import { ActionsService } from '../../../core/services/actions.service';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: TrucksService }],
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
  data = inject(TrucksService);
  a = inject(ActionsService);
  router = inject(Router);
  route = inject(ActivatedRoute);
  params = toSignal(this.route.paramMap);
  truck = computed(() => this.data.trucks().find((truck) => truck.id === this.data.detail()?.id));
  loads = computed(() =>
    this.data.loads().filter((load) => this.data.loadTrip(load.id)?.truckId === this.truck()?.id),
  );
  expenses = computed(() => this.data.expenses().filter((e) => e.truckId === this.truck()?.id));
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
  documents = computed(() =>
    this.data
      .documents()
      .filter(
        (e) =>
          this.trips().some((t) => t.id === e.tripId) ||
          this.expenses().some((x) => x.id === e.expenseId),
      ),
  );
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
    { field: 'fileName', label: 'Document' },
    { field: 'type', label: 'Type' },
    { field: 'loadId', label: 'Load', type: 'load' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  reviewDocuments() {
    this.router.navigate(['/documents']);
  }
}
