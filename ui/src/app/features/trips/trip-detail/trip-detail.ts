import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { TabsModule } from 'primeng/tabs';
import { DataTable } from '../../../shared/components/data-table';
import {
  documentColumns,
  expenseColumns,
  fuelColumns,
} from '../../../shared/components/domain-columns';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { SHARED } from '../../../shared/components/ui';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { fuelRow } from '../../../shared/utils/view-rows';
import { LoadsService } from '../../loads/loads.service';
import { TripPerDiem } from '../../per-diems/trip-per-diem/trip-per-diem';
import { TripRoutePlanner } from '../trip-route-planner/trip-route-planner';
import { TripsService } from '../trips.service';

import { TRIP_STATUSES } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { TripStatus } from '../trips.models';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: TripsService }],
  selector: 'app-trip-detail',
  imports: [
    TripPerDiem,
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
  private loadsService = inject(LoadsService);
  data = inject(TripsService);
  a = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  trip = this.data.detail;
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
        await this.loadsService.removeLoadFromTrip(id, this.trip()!.id);
        this.a.notify(`${id} is available for dispatch again.`);
      },
    );
  }
  loadFor(loadId: string) {
    return this.data.loads().find((load) => load.id === loadId);
  }
}
