import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { createDetailTabState } from '../../../shared/utils/detail-tab-state';
import { MenuModule } from 'primeng/menu';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { firstValueFrom, tap } from 'rxjs';
import { DataTable } from '../../../shared/components/data-table';
import {
  documentColumns,
  expenseColumns,
  fuelColumns,
} from '../../../shared/components/domain-columns';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { SHARED } from '../../../shared/components/ui';
import { financialSummary } from '../../../shared/utils/financial-summary';
import { loadView } from '../../loads/load-presentation';
import { DetailLoading } from '../../detail-loading';
import { DocumentRecord } from '../../documents/documents.models';
import { Expense } from '../../expenses/expenses.models';
import { FuelTransaction } from '../../fuel/fuel.models';
import { Load } from '../../loads/loads.models';
import { LoadsService } from '../../loads/loads.service';
import { TripPerDiem } from '../../per-diems/trip-per-diem/trip-per-diem';
import { TripExecutionDialog } from './trip-execution-dialog';
import { Trip, TripLoad } from '../trips.models';
import { TripsService } from '../trips.service';
import { AppRessource } from '../../../core/config/domain-options';

@Component({
  selector: 'app-trip-detail',
  imports: [
    MenuModule,
    DetailLoading,
    RemotePageState,
    TripPerDiem,
    TripExecutionDialog,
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

  private readonly commandDestroy = inject(DestroyRef);
  perDiemOpen = signal(false);
  private loadsService = inject(LoadsService);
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
      .filter((assignment) => assignment.status !== 'REMOVED')
      .sort((a, b) => a.sequence - b.sequence),
  );
  expenses = this.readExpenses;
  fuels = this.readFuels;
  documents = computed(() => this.readDocuments());
  expenseColumns = expenseColumns;
  fuelColumns = fuelColumns;
  documentColumns = documentColumns;
  remove(id: string) {
    this.a.confirm(
      `Remove ${id} from Trip ${this.trip()?.id}? The load will become available for dispatch again.`,
      async () => {
        await firstValueFrom(
          this.loadsService.removeFromTrip(id, this.trip()!.id).pipe(
            tap(() => this.refresh()),
            takeUntilDestroyed(this.commandDestroy),
          ),
        );
        this.a.notify(`${id} is available for dispatch again.`);
      },
    );
  }
}
