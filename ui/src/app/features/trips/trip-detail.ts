import { TripPerDiem } from '../per-diems/trip-per-diem';
import { TripRoutePlanner } from './components/trip-route-planner';
import { TabsModule } from 'primeng/tabs';
import { SelectModule } from 'primeng/select';
import { ButtonModule } from 'primeng/button';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Component, inject, computed } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { SHARED } from '../../shared/components/ui';
import { DataTable } from '../../shared/components/data-table';
import { RelationshipStrip } from '../../shared/components/relationship-strip';
import {
  expenseColumns,
  fuelColumns,
  documentColumns,
} from '../../shared/components/domain-columns';
import { fuelRow } from '../../shared/utils/view-rows';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
import { TripStatus } from '../../core/models/models';
import { TRIP_STATUSES } from '../../core/config/domain-options';
@Component({
  selector: 'app-trip-detail',
  imports: [TripPerDiem,
    TripRoutePlanner,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    SelectModule,
    TabsModule,
    ...SHARED,
    DataTable,
    RelationshipStrip,
  ],
  templateUrl: './trip-detail.html',
})
export class TripDetail {
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  trip = computed(() => this.data.trips().find((t) => t.id === this.params()?.get('id')));
  financial = computed(() => this.data.tripFinance(this.trip()?.id || ''));
  loads = computed(() => this.data.tripLoads(this.trip()?.id || ''));
  assignments = computed(() =>
    this.data
      .tripLoadLinks()
      .filter(
        (assignment) => assignment.tripId === this.trip()?.id && assignment.status !== 'REMOVED',
      )
      .sort((a, b) => a.sequence - b.sequence),
  );
  segments = computed(() =>
    this.data
      .tripSegments()
      .filter((segment) => segment.tripId === this.trip()?.id)
      .sort(
        (a, b) =>
          (this.data.tripStops().find((s) => s.id === a.fromTripStopId)?.plannedSequence ?? 0) -
          (this.data.tripStops().find((s) => s.id === b.fromTripStopId)?.plannedSequence ?? 0),
      ),
  );
  expenses = computed(() => this.data.tripExpenses(this.trip()?.id || ''));
  fuels = computed(() =>
    this.data
      .fuels()
      .filter((f) => f.tripId === this.trip()?.id)
      .map((f) => fuelRow(this.data, f)),
  );
  documents = computed(() =>
    this.data
      .documents()
      .filter((d) => d.tripId === this.trip()?.id || this.loads().some((l) => l.id === d.loadId)),
  );
  expenseColumns = expenseColumns;
  fuelColumns = fuelColumns;
  documentColumns = documentColumns;
  statuses: TripStatus[] = [...TRIP_STATUSES];
  async setStatus(status: TripStatus) {
    const apply = async () => {
      await this.data.setTripStatus(this.trip()!.id, status);
      this.a.notify('Trip status updated.');
    };
    if (status === 'CANCELLED' || status === 'COMPLETED')
      this.a.confirm(`Mark trip ${status.toLowerCase()}?`, apply);
    else
      try {
        await this.a.run(apply);
      } catch (e) {
        this.a.notify((e as Error).message, 'Check trip', 'warn');
      }
  }
  complete() {
    this.setStatus('COMPLETED');
  }
  remove(id: string) {
    this.a.confirm(
      `Remove ${id} from Trip ${this.trip()?.id}? The load will become available for dispatch again.`,
      async () => {
        await this.data.removeLoadFromTrip(id);
        this.a.notify(`${id} is available for dispatch again.`);
      },
    );
  }
  loadFor(loadId: string) {
    return this.data.loads().find((load) => load.id === loadId);
  }
}
