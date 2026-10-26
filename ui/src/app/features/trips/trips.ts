import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { DataTable } from '../../shared/components/data-table';
import { tripColumns } from '../../shared/components/domain-columns';
import { SHARED } from '../../shared/components/ui';
import { RemoteSelect } from '../../shared/forms/remote-select';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { tripRow } from '../../shared/utils/view-rows';
import { TripsService } from './trips.service';

import { TRIP_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: TripsService }],
  selector: 'app-trips',
  imports: [
    RemoteSelect,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './trips.html',
})
export class Trips {
  private remoteFilters = bindRemoteFilters(() => ({
    status: this.status(),
    truckId: this.truck(),
    trailerId: this.trailer(),
    driverId: this.driver(),
    dateFrom: this.date() || undefined,
    origin: this.origin(),
    destination: this.destination(),
  }));
  data = inject(TripsService);
  a = inject(ActionsService);
  columns = tripColumns;
  status = signal('');
  truck = signal('');
  trailer = signal('');
  driver = signal('');
  date = signal('');
  origin = signal('');
  destination = signal('');
  more = false;
  statuses = [...TRIP_STATUSES];
  rows = computed(() => this.data.trips().map((t) => tripRow(this.data, t)));
  active = computed(
    () => this.data.trips().filter((t) => ['IN_PROGRESS', 'DISPATCHED'].includes(t.status)).length,
  );
  miles = computed(() => this.rows().reduce((s, t) => s + t.totalMiles, 0));
  deadhead = computed(() => this.rows().reduce((s, t) => s + t.deadheadMiles, 0));
  profit = computed(() => this.rows().reduce((s, t) => s + t.profit, 0));
  reset() {
    this.status.set('');
    this.truck.set('');
    this.trailer.set('');
    this.driver.set('');
    this.date.set('');
    this.origin.set('');
    this.destination.set('');
  }
}
