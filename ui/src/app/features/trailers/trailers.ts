import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { Component, inject, signal, computed } from '@angular/core';
import { SHARED } from '../../shared/components/ui';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
import { ASSET_STATUSES } from '../../core/config/domain-options';
@Component({
  selector: 'app-trailers',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    SelectModule,
    ...SHARED,
  ],
  templateUrl: './trailers.html',
})
export class Trailers {
  private remoteFilters = bindRemoteFilters(() => ({
    search: this.query(),
    status: this.status()?.toUpperCase().replaceAll(' ', '_'),
  }));
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  query = signal('');
  status = signal('');
  statuses = [...ASSET_STATUSES];
  cards = computed(() =>
    this.data.trailers().map((trailer) => {
      const trip = this.data
        .trips()
        .find(
          (candidate) =>
            candidate.trailerId === trailer.id &&
            ['IN_PROGRESS', 'DISPATCHED'].includes(candidate.status),
        );
      return {
        ...trailer,
        truck: this.data.label(trip?.truckId, 'truck'),
        driver: this.data.label(trip?.driverId, 'driver'),
        tripId: trip?.id || '',
        tripNumber: trip?.tripNumber || '',
        finance: this.data.entityFinance('trailer', trailer.id),
        inspectionDue: Date.parse(trailer.inspectionExpiration) <= Date.now(),
      };
    }),
  );
  filtered = computed(() => this.cards());
  assigned = computed(
    () => this.data.trailers().filter((trailer) => trailer.status === 'Assigned').length,
  );
  profit = computed(() => this.cards().reduce((sum, trailer) => sum + trailer.finance.profit, 0));
  inspectionsDue = computed(() => this.cards().filter((trailer) => trailer.inspectionDue).length);
}
