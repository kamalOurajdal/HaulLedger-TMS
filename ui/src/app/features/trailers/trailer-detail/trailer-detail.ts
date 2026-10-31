import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { createDetailTabState } from '../../../shared/utils/detail-tab-state';
import { Trailer } from '../trailers.models';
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
  loadColumns,
  maintenanceColumns,
  tripColumns,
} from '../../../shared/components/domain-columns';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { SHARED } from '../../../shared/components/ui';
import { financialSummary } from '../../../shared/utils/financial-summary';
import { recordLabel } from '../../../shared/utils/record-label';
import { DocumentRecord } from '../../documents/documents.models';
import { Expense } from '../../expenses/expenses.models';
import { Load } from '../../loads/loads.models';
import { MaintenanceRecord } from '../../maintenance/maintenance.models';
import { Trip } from '../../trips/trips.models';
import { TrailersService } from '../trailers.service';
import { AppRessource } from '../../../core/config/domain-options';

@Component({
  selector: 'app-trailer-detail',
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
    RelationshipStrip,
  ],
  templateUrl: './trailer-detail.html',
})
export class TrailerDetail extends ResourceDetailBase<Trailer, TrailersService> {
  constructor() {
    super(AppRessource.TRAILERS, inject(TrailersService));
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
  trailer = this.readDetail;
  trip = computed(() => this.trailer()?.currentTrip);
  finance = computed(() =>
    this.trailer() ? this.readEntityFinance('trailer', this.trailer()!.id) : null,
  );
  loads = computed(() => this.readLoads());
  expenses = this.readExpenses;
  maintenance = this.readMaintenance;
  documents = computed(() => this.readDocuments());
  trips = this.readTrips;
  inspectionDue = computed(() =>
    this.trailer() ? Date.parse(this.trailer()!.inspectionExpiration ?? '') <= Date.now() : false,
  );
  tripColumns = tripColumns;
  expenseColumns = expenseColumns;
  loadColumns = loadColumns;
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
