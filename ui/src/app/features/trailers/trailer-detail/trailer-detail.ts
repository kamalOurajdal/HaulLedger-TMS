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
  maintenanceColumns,
  tripColumns,
} from '../../../shared/components/domain-columns';
import { LoadTable } from '../../../shared/components/load-table';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { SHARED } from '../../../shared/components/ui';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { maintenanceRow, tripRow } from '../../../shared/utils/view-rows';
import { TrailersService } from '../trailers.service';

import { ActionsService } from '../../../core/services/actions.service';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: TrailersService }],
  selector: 'app-trailer-detail',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    ...SHARED,
    LoadTable,
    DataTable,
    RelationshipStrip,
  ],
  templateUrl: './trailer-detail.html',
})
export class TrailerDetail {
  data = inject(TrailersService);
  a = inject(ActionsService);
  router = inject(Router);
  route = inject(ActivatedRoute);
  params = toSignal(this.route.paramMap);
  trailer = this.data.detail;
  trip = computed(() =>
    this.data
      .trips()
      .find(
        (candidate) =>
          candidate.trailerId === this.trailer()?.id &&
          ['IN_PROGRESS', 'DISPATCHED'].includes(candidate.status),
      ),
  );
  finance = computed(() =>
    this.trailer() ? this.data.entityFinance('trailer', this.trailer()!.id) : null,
  );
  loads = computed(() =>
    this.data
      .loads()
      .filter((load) => this.data.loadTrip(load.id)?.trailerId === this.trailer()?.id),
  );
  expenses = computed(() =>
    this.data.expenses().filter((expense) => expense.trailerId === this.trailer()?.id),
  );
  maintenance = computed(() =>
    this.data
      .maintenance()
      .filter((entry) => entry.trailerId === this.trailer()?.id)
      .map((entry) => maintenanceRow(this.data, entry)),
  );
  documents = computed(() =>
    this.data
      .documents()
      .filter(
        (document) =>
          this.trips().some((t) => t.id === document.tripId) ||
          this.expenses().some((e) => e.id === document.expenseId),
      ),
  );
  trips = computed(() =>
    this.data
      .trips()
      .filter((trip) => trip.trailerId === this.trailer()?.id)
      .map((trip) => tripRow(this.data, trip)),
  );
  inspectionDue = computed(() =>
    this.trailer() ? Date.parse(this.trailer()!.inspectionExpiration ?? '') <= Date.now() : false,
  );
  tripColumns = tripColumns;
  expenseColumns = expenseColumns;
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
