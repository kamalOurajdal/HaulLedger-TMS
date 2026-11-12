import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { TabsModule } from 'primeng/tabs';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { financialSummary } from '../../../shared/utils/financial-summary';
import { DetailLoading } from '../../detail-loading';
import { DocumentsTable } from '../../documents/documents-table';
import { ExpensesTable } from '../../expenses/expenses-table';
import { FuelTable } from '../../fuel/fuel-table';
import { LoadsTable } from '../../loads/loads-table';
import { TripPerDiem } from '../../per-diems/trip-per-diem/trip-per-diem';
import { TripCancelDialog } from '../trip-cancel-dialog';
import { canAssignTrip, removableTripLoads } from '../trip-rules';
import { TripsActions } from '../trips-actions';
import { Trip, TripLoad, TripLoadStatus, TripStatus } from '../trips.models';
import { TripsService } from '../trips.service';
import { TripExecutionDialog } from './trip-execution-dialog';

@Component({
  providers: [TripsActions],
  selector: 'app-trip-detail',
  imports: [
    TripCancelDialog,
    LoadsTable,
    FuelTable,
    ExpensesTable,
    DocumentsTable,
    TripExecutionDialog,
    DialogModule,
    DetailLoading,
    RemotePageState,
    TripPerDiem,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    ...SHARED,

    RelationshipStrip,
  ],
  templateUrl: './trip-detail.html',
})
export class TripDetail extends ResourceDetailBase<Trip, TripsService> {
  readonly rowActions = inject(TripsActions);
  private readonly clearContext = effect(() => {
    this.recordId();
    this.rowActions.tripExecution.set(null);
    this.rowActions.cancellation.set(null);
  });
  readonly removableLoads = removableTripLoads;
  readonly tripsTableActions = this.rowActions.tripsTableActions;
  readonly tripExecution = this.rowActions.tripExecution;
  removeTripLoad = this.rowActions.removeTripLoad.bind(this.rowActions);

  constructor() {
    super(AppRessource.TRIPS, inject(TripsService));
  }

  readonly tripStatus = TripStatus;
  perDiemOpen = signal(false);
  appResource = AppRessource;
  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly selectedTab = signal('Overview');
  readonly readTripLoadLinks = computed<TripLoad[]>(() => this.readDetail()?.tripLoad_trip ?? []);
  readonly a = this.actionService;
  trip = this.readDetail;
  financial = computed(() => financialSummary(this.financials()));
  assignments = computed(() =>
    this.readTripLoadLinks()
      .filter((assignment) => assignment.status !== TripLoadStatus.REMOVED)
      .sort((a, b) => a.sequence - b.sequence),
  );

  readonly commands = inject(ActionsService);

  canAddLoad() {
    const trip = this.trip();
    return !!trip && this.auth.hasAccess(['OWNER', 'ADMIN', 'DISPATCHER']) && canAssignTrip(trip);
  }
}
