import { CommonModule } from '@angular/common';
import { Component, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { ActionsService } from '../../core/services/actions.service';
import { TripCancelDialog } from './trip-cancel-dialog';
import { TripExecutionDialog } from './trip-detail/trip-execution-dialog';
import { removableTripLoads } from './trip-rules';
import { TripsActions } from './trips-actions';

import { AppRessource } from '../../core/config/domain-options';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';

import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { Trip } from './trips.models';
import { TripsService } from './trips.service';

@Component({
  providers: [TripsActions],
  selector: 'app-trips-table',
  imports: [
    TripCancelDialog,
    TripExecutionDialog,
    DialogModule,
    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectModule,
    RemotePageState,
    DataTable,
    ...SHARED,
  ],
  templateUrl: './trips-table.html',
})
export class TripsTable extends ResourceTableBase<Trip> {
  readonly rowActions = inject(TripsActions);
  private readonly clearContext = effect(() => {
    this.table.query();
    this.rowActions.tripExecution.set(null);
    this.rowActions.cancellation.set(null);
  });
  readonly tripsTableActions = this.rowActions.tripsTableActions;
  readonly tripExecution = this.rowActions.tripExecution;
  removeTripLoad = this.rowActions.removeTripLoad.bind(this.rowActions);

  constructor() {
    super(AppRessource.TRIPS, inject(TripsService));
  }

  readonly commands = inject(ActionsService);
  readonly removableLoads = removableTripLoads;
}
