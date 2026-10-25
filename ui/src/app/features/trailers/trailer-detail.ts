import {
  tripColumns,
  expenseColumns,
  maintenanceColumns,
} from '../../shared/components/domain-columns';
import { tripRow, maintenanceRow } from '../../shared/utils/view-rows';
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
import { RelationshipStrip } from '../../shared/components/relationship-strip';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
@Component({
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
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  router = inject(Router);
  route = inject(ActivatedRoute);
  params = toSignal(this.route.paramMap);
  trailer = computed(() => this.data.trailers().find((t) => t.id === this.params()?.get('id')));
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
    this.data.documents().filter((document) => document.trailerId === this.trailer()?.id),
  );
  trips = computed(() =>
    this.data
      .trips()
      .filter((trip) => trip.trailerId === this.trailer()?.id)
      .map((trip) => tripRow(this.data, trip)),
  );
  inspectionDue = computed(() =>
    this.trailer() ? Date.parse(this.trailer()!.inspectionExpiration) <= Date.now() : false,
  );
  tripColumns = tripColumns;
  expenseColumns = expenseColumns;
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
