import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { createDetailTabState } from '../../../shared/utils/detail-tab-state';
import { recordLabel } from '../../../shared/utils/record-label';
import { MenuModule } from 'primeng/menu';
import { DetailLoading } from '../../detail-loading';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { Column, DataTable } from '../../../shared/components/data-table';
import {
  expenseColumns,
  fuelColumns,
  loadColumns,
  maintenanceColumns,
  tripColumns,
} from '../../../shared/components/domain-columns';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { SHARED } from '../../../shared/components/ui';
import { financialSummary } from '../../../shared/utils/financial-summary';
import { DocumentRecord } from '../../documents/documents.models';
import { Expense } from '../../expenses/expenses.models';
import { FuelTransaction } from '../../fuel/fuel.models';
import { Load } from '../../loads/loads.models';
import { MaintenanceRecord } from '../../maintenance/maintenance.models';
import { Trip } from '../../trips/trips.models';
import { Truck } from '../trucks.models';
import { TrucksService } from '../trucks.service';
import { AppRessource } from '../../../core/config/domain-options';

@Component({
  selector: 'app-truck-detail',
  imports: [
    MenuModule,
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
}
