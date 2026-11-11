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
import { Column, DataTable, TableAction } from '../../../shared/components/data-table';
import {
  expenseColumns,
  fuelColumns,
  loadColumns,
  maintenanceColumns,
  tripColumns,
} from '../../../shared/components/domain-columns';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { HasAccessPipe } from '../../../shared/pipes/has-access.pipe';
import { createDetailTabState } from '../../../shared/utils/detail-tab-state';
import { financialSummary } from '../../../shared/utils/financial-summary';
import { recordLabel } from '../../../shared/utils/record-label';
import { DetailLoading } from '../../detail-loading';
import { DocumentRecord } from '../../documents/documents.models';
import { Expense } from '../../expenses/expenses.models';
import { FuelTransaction } from '../../fuel/fuel.models';
import { canAssignLoad, canEditLoad, canInvoiceLoad, canRemoveLoad } from '../../loads/load-rules';
import { Load } from '../../loads/loads.models';
import { LoadsService } from '../../loads/loads.service';
import { MaintenanceRecord } from '../../maintenance/maintenance.models';
import { TripExecutionDialog } from '../../trips/trip-detail/trip-execution-dialog';
import {
  canAssignTrip,
  canCompleteTrip,
  canDispatchTrip,
  canEditTrip,
  canStartTrip,
  removableTripLoads,
} from '../../trips/trip-rules';
import { Trip, TripExecutionMode, TripLoad, TripStatus } from '../../trips/trips.models';
import { TripsService } from '../../trips/trips.service';
import { Truck } from '../trucks.models';
import { TrucksService } from '../trucks.service';

@Component({
  selector: 'app-truck-detail',
  imports: [
    HasAccessPipe,
    TooltipModule,
    TripExecutionDialog,
    DialogModule,
    DetailLoading,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './truck-detail.html',
})
export class TruckDetail extends ResourceDetailBase<Truck, TrucksService> {
  constructor() {
    super(AppRessource.TRUCKS, inject(TrucksService));
  }

  readonly recordLabel = recordLabel;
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
  private readonly tripsTab = createDetailTabState({
    tab: 'Trips',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.trips(id, page, { ...sort }),
  });
  readonly tripsState = this.tripsTab.state;
  readonly tripsPageChanges = this.tripsTab.pageChanges;
  readonly tripsSort = this.tripsTab.sort;
  private readonly loadsTab = createDetailTabState({
    tab: 'Loads',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.loads(id, page, { ...sort }),
  });
  readonly loadsState = this.loadsTab.state;
  readonly loadsPageChanges = this.loadsTab.pageChanges;
  readonly loadsSort = this.loadsTab.sort;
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
  private readonly maintenanceTab = createDetailTabState({
    tab: 'Maintenance',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.maintenance(id, page, { ...sort }),
  });
  readonly maintenanceState = this.maintenanceTab.state;
  readonly maintenancePageChanges = this.maintenanceTab.pageChanges;
  readonly maintenanceSort = this.maintenanceTab.sort;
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
  readonly readMaintenance = computed<MaintenanceRecord[]>(
    () => (this.maintenanceState()?.value?.data ?? []) as MaintenanceRecord[],
  );
  readonly readTrips = computed<Trip[]>(() => (this.tripsState()?.value?.data ?? []) as Trip[]);
  readEntityFinance(kind: 'truck' | 'trailer' | 'driver', id: string) {
    return financialSummary(this.financials());
  }
  readonly a = this.actionService;
  router = inject(Router);
  truck = this.readDetail;
  loads = computed(() => this.readLoads());
  expenses = this.readExpenses;
  fuel = this.readFuels;
  maintenance = this.readMaintenance;
  documents = computed(() => this.readDocuments());
  trips = this.readTrips;
  finance = computed(() => this.readEntityFinance('truck', this.truck()?.id ?? ''));
  tripColumns = tripColumns;
  expenseColumns = expenseColumns;
  fuelColumns = fuelColumns;
  maintenanceColumns = maintenanceColumns;
  loadColumns = loadColumns;
  documentColumns: Column[] = [
    { field: 'fileName', label: 'Document' },
    { field: 'type', label: 'Type' },
    { field: 'loadId', label: 'Load', type: 'load' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  reviewDocuments() {
    this.router.navigate(['/documents']);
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

  readonly loadsTableActions: TableAction<Load>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/loads', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit load',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canEditLoad(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Load', row.id),
    },
    {
      icon: 'pi pi-send',
      tooltip: 'Assign to trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canAssignLoad(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Dispatch Load', row.id),
    },
    {
      icon: 'pi pi-times',
      tooltip: 'Remove from trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canRemoveLoad(row),
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.removeLoad(row),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'Create invoice',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => canInvoiceLoad(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.open('Create Invoice', row.id, {
          customerId: row.customerId,
          loadId: row.id,
        }),
    },
    {
      icon: 'pi pi-copy',
      tooltip: 'Duplicate load',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => !row.deletedAt,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Duplicate Load', row.id),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.LOADS, row, row.loadNumber, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Cancel',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.LOADS, row, row.loadNumber, RecordAction.CANCEL),
    },
  ];

  readonly maintenanceTableActions: TableAction<MaintenanceRecord>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/maintenance', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Maintenance', row.id),
    },
    {
      icon: 'pi pi-plus',
      tooltip: 'Add expense',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Maintenance', row.id, { addExpense: true }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.MAINTENANCE,
          row,
          'MaintenanceRecord',
          RecordAction.DELETE,
        ),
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

  readonly trucksTableActions: TableAction<Truck>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/trucks', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Truck', row.id),
    },
    {
      icon: 'pi pi-gauge',
      tooltip: 'Add fuel',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Add Fuel', row.id, { truckId: row.id }),
    },
    {
      icon: 'pi pi-wrench',
      tooltip: 'Log maintenance',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Add Maintenance', row.id, { truckId: row.id }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.TRUCKS, row, row.unitNumber, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.TRUCKS, row, row.unitNumber, RecordAction.DEACTIVATE),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.TRUCKS, row, row.unitNumber, RecordAction.ACTIVATE),
    },
  ];

  private readonly loadData = inject(LoadsService);
  removeLoad(load: Load) {
    const tripId = load.assignment?.tripId;
    if (!tripId || !canRemoveLoad(load)) return;
    this.commands.confirmFor(
      AppRessource.LOADS,
      `Remove ${load.loadNumber} from its trip? The load will become available for dispatch again.`,
      () =>
        this.commands.mutate(
          this.loadData.removeFromTrip(load.id, tripId),
          'Load removed from trip.',
        ),
    );
  }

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
}
