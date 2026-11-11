import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { TabsModule } from 'primeng/tabs';
import { TooltipModule } from 'primeng/tooltip';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { ApiClient } from '../../../data-access/http/api-client';
import { RecordAction } from '../../../domain/models/record-state';
import { DataTable, TableAction } from '../../../shared/components/data-table';
import {
  documentColumns,
  expenseColumns,
  fuelColumns,
} from '../../../shared/components/domain-columns';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { HasAccessPipe } from '../../../shared/pipes/has-access.pipe';
import { createDetailTabState } from '../../../shared/utils/detail-tab-state';
import { financialSummary } from '../../../shared/utils/financial-summary';
import { DetailLoading } from '../../detail-loading';
import { DocumentRecord } from '../../documents/documents.models';
import { Expense } from '../../expenses/expenses.models';
import { FuelTransaction } from '../../fuel/fuel.models';
import { loadView } from '../../loads/load-presentation';
import { Load } from '../../loads/loads.models';
import { LoadsService } from '../../loads/loads.service';
import { TripPerDiem } from '../../per-diems/trip-per-diem/trip-per-diem';
import {
  canAssignTrip,
  canCompleteTrip,
  canDispatchTrip,
  canEditTrip,
  canStartTrip,
  removableTripLoads,
} from '../trip-rules';
import { Trip, TripExecutionMode, TripLoad, TripLoadStatus, TripStatus } from '../trips.models';
import { TripsService } from '../trips.service';
import { TripExecutionDialog } from './trip-execution-dialog';

@Component({
  selector: 'app-trip-detail',
  imports: [
    HasAccessPipe,
    TooltipModule,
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
    DataTable,
    RelationshipStrip,
  ],
  templateUrl: './trip-detail.html',
})
export class TripDetail extends ResourceDetailBase<Trip, TripsService> {
  constructor() {
    super(AppRessource.TRIPS, inject(TripsService));
  }

  readonly tripStatus = TripStatus;
  canRemove(loadId: string) {
    const trip = this.trip();
    return (
      this.actionAuth.hasAccess(['OWNER', 'ADMIN', 'DISPATCHER']) &&
      !!trip &&
      removableTripLoads(trip).some((link) => link.loadId === loadId)
    );
  }
  perDiemOpen = signal(false);
  appResource = AppRessource;
  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly selectedTab = signal('Overview');
  private readonly documentsTab = createDetailTabState({
    tab: 'Documents',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.documents(id, page, { ...sort }),
  });
  readonly documentsState = this.documentsTab.state;
  readonly documentsPageChanges = this.documentsTab.pageChanges;
  readonly documentsSort = this.documentsTab.sort;
  private readonly loadsTab = createDetailTabState({
    tab: 'Loads',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page) => this.data.loads(id, page),
  });
  readonly loadsState = this.loadsTab.state;
  readonly loadsPageChanges = this.loadsTab.pageChanges;
  private readonly expensesTab = createDetailTabState({
    tab: 'Expenses',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.expenses(id, page, { ...sort }),
  });
  readonly expensesState = this.expensesTab.state;
  readonly expensesPageChanges = this.expensesTab.pageChanges;
  readonly expensesSort = this.expensesTab.sort;
  private readonly fuelsTab = createDetailTabState({
    tab: 'Fuel',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.fuel(id, page, { ...sort }),
  });
  readonly fuelsState = this.fuelsTab.state;
  readonly fuelsPageChanges = this.fuelsTab.pageChanges;
  readonly fuelsSort = this.fuelsTab.sort;
  readonly readDocuments = computed<DocumentRecord[]>(
    () => (this.documentsState()?.value?.data ?? []) as DocumentRecord[],
  );
  readonly readExpenses = computed<Expense[]>(
    () => (this.expensesState()?.value?.data ?? []) as Expense[],
  );
  readonly readFuels = computed<FuelTransaction[]>(
    () => (this.fuelsState()?.value?.data ?? []) as FuelTransaction[],
  );
  readonly readLoads = computed<Load[]>(() => (this.loadsState()?.value?.data ?? []) as Load[]);
  readonly readTripLoadLinks = computed<TripLoad[]>(() => this.readDetail()?.tripLoad_trip ?? []);
  readLoadView(load: Load) {
    return loadView(load);
  }
  readonly a = this.actionService;
  trip = this.readDetail;
  financial = computed(() => financialSummary(this.financials()));
  loads = computed(() => this.readLoads());
  assignments = computed(() =>
    this.readTripLoadLinks()
      .filter((assignment) => assignment.status !== TripLoadStatus.REMOVED)
      .sort((a, b) => a.sequence - b.sequence),
  );
  expenses = this.readExpenses;
  fuels = this.readFuels;
  documents = computed(() => this.readDocuments());
  expenseColumns = expenseColumns;
  fuelColumns = fuelColumns;
  documentColumns = documentColumns;
  remove(id: string) {
    const trip = this.trip();
    const link = trip && removableTripLoads(trip).find((item) => item.loadId === id);
    if (trip && link) this.removeTripLoad(trip, link);
  }

  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);
  private readonly actionApi = inject(ApiClient);

  readonly documentsTableActions: TableAction<DocumentRecord>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'Review',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.actionRouter.navigate(['/documents'], { queryParams: { documentId: row.id } }),
    },
    {
      icon: 'pi pi-check',
      tooltip: 'Mark verified',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      visible: (row) => row.status === 'UPLOADED',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.run(() =>
          this.commands.mutate(
            this.actionApi.patch(`documents/${row.id}`, { status: 'VERIFIED' }),
            'Document verified.',
          ),
        ),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.DOCUMENTS, row, row.fileName, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-inbox',
      tooltip: 'Archive',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.DOCUMENTS, row, row.fileName, RecordAction.ARCHIVE),
    },
  ];

  readonly expensesTableActions: TableAction<Expense>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/expenses', row.id]),
    },
    {
      icon: 'pi pi-wrench',
      tooltip: 'Manage maintenance expenses',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => !!row.maintenanceRecordId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Maintenance', row.maintenanceRecordId!),
    },
    {
      icon: 'pi pi-upload',
      tooltip: 'Upload document',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.uploadDocument(),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.EXPENSES, row, 'Expense', RecordAction.DELETE),
    },
    {
      icon: 'pi pi-minus-circle',
      tooltip: 'Remove driver adjustment',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.EXPENSES,
          row,
          'Expense',
          RecordAction.REMOVE_ADJUSTMENT,
        ),
    },
  ];

  readonly fuelTableActions: TableAction<FuelTransaction>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/fuel', row.id]),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'View expense',
      visible: (row) => !!row.expenseId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/expenses', row.expenseId]),
    },
    {
      icon: 'pi pi-upload',
      tooltip: 'Upload document',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      visible: (row) => !!row.expenseId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.uploadDocument(),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.FUEL, row, 'FuelTransaction', RecordAction.DELETE),
    },
  ];

  readonly tripsTableActions: TableAction<Trip>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/trips', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canEditTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Trip', row.id),
    },
    {
      icon: 'pi pi-user',
      tooltip: 'Assign driver',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canAssignTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Trip', row.id),
    },
    {
      icon: 'pi pi-truck',
      tooltip: 'Assign truck / trailer',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canAssignTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Trip', row.id),
    },
    {
      icon: 'pi pi-plus',
      tooltip: 'Add load',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canAssignTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Assign Existing Load', row.id),
    },
    {
      icon: 'pi pi-times',
      tooltip: 'Remove load',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => removableTripLoads(row).length > 0,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.tripRemoval.set(row),
    },
    {
      icon: 'pi pi-send',
      tooltip: 'Dispatch trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canDispatchTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.confirmFor(AppRessource.TRIPS, `Dispatch ${row.tripNumber}?`, () =>
          this.commands.mutate(
            this.tripData.setTripStatus(row.id, TripStatus.DISPATCHED),
            'Trip dispatched.',
          ),
        ),
    },
    {
      icon: 'pi pi-play',
      tooltip: 'Start trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canStartTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.executeTrip(row.id, TripExecutionMode.START),
    },
    {
      icon: 'pi pi-check-circle',
      tooltip: 'Complete trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canCompleteTrip(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.executeTrip(row.id, TripExecutionMode.COMPLETE),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'Add expense',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => !row.deletedAt,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.open('Add Expense', row.id, {
          tripId: row.id,
          truckId: row.truckId,
          driverId: row.driverId,
          trailerId: row.trailerId ?? '',
        }),
    },
    {
      icon: 'pi pi-gauge',
      tooltip: 'Add fuel',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => !row.deletedAt,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.open('Add Fuel', row.id, {
          tripId: row.id,
          truckId: row.truckId,
          driverId: row.driverId,
          trailerId: row.trailerId ?? '',
        }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.TRIPS, row, row.tripNumber, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Cancel',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.TRIPS, row, row.tripNumber, RecordAction.CANCEL),
    },
  ];

  private readonly actionAuth = inject(AuthStore);

  private readonly tripData = inject(TripsService);
  private readonly tripLoads = inject(LoadsService);
  readonly tripExecution = signal<{ trip: Trip; mode: TripExecutionMode } | null>(null);
  readonly tripRemoval = signal<Trip | null>(null);
  readonly removableLoads = removableTripLoads;
  private readonly clearTripSelection = effect(() => {
    this.actionAuth.company();
    this.tripExecution.set(null);
    this.tripRemoval.set(null);
  });
  private executeTrip(id: string, mode: TripExecutionMode) {
    const companyId = this.actionAuth.company()?.id;
    return this.commands.run(async () => {
      const trip = await firstValueFrom(this.tripData.get(id));
      if (companyId !== this.actionAuth.company()?.id) return;
      if (!this.commands.canManage(AppRessource.TRIPS)) return;
      if (!(mode === TripExecutionMode.START ? canStartTrip(trip) : canCompleteTrip(trip))) {
        this.commands.saved.next();
        throw new Error(
          'This trip is no longer eligible for that action. Review its current assignments and status.',
        );
      }
      this.tripExecution.set({ trip, mode });
    });
  }
  removeTripLoad(trip: Trip, link: TripLoad) {
    if (!removableTripLoads(trip).some((item) => item.id === link.id)) return;
    this.commands.confirmFor(
      AppRessource.TRIPS,
      `Remove ${link.load?.loadNumber ?? link.loadId} from ${trip.tripNumber}? The load will become available for dispatch again.`,
      async () => {
        await this.commands.mutate(
          this.tripLoads.removeFromTrip(link.loadId, trip.id),
          'Load removed from trip.',
        );
        this.tripRemoval.set(null);
      },
    );
  }

  canAddLoad() {
    const trip = this.trip();
    return (
      !!trip && this.actionAuth.hasAccess(['OWNER', 'ADMIN', 'DISPATCHER']) && canAssignTrip(trip)
    );
  }
}
