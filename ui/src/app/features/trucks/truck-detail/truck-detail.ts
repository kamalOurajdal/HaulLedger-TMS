import { MenuModule } from 'primeng/menu';
import { LifecycleActionsService } from '../../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../../domain/models/lifecycle';
import { DetailLoading } from '../../detail-loading';
import { TableSort } from '../../../shared/components/table-sorting';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { Subject, combineLatest, filter, startWith, switchMap, take } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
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
import { requestState } from '../../../shared/utils/request-state';
import {
  fuelRow,
  maintenanceRow,
  tripRow,
  truckRow,
  expenseRow,
  loadView,
} from '../../../shared/utils/view-rows';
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
export class TruckDetail {
  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('trucks', record);
  }
  activeTrailerForTruck(id: string) {
    return this.readDetail()?.trip_truck?.find(
      (t) => t.truckId === id && ['DISPATCHED', 'IN_PROGRESS'].includes(t.status),
    )?.trailerId;
  }
  data = inject(TrucksService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  appResource = AppRessource;
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  private readonly routeParams = toSignal(inject(ActivatedRoute).paramMap);
  readonly recordId = computed(() => this.routeParams()?.get('id') ?? '');
  readonly detailState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
    ]).pipe(switchMap(([id]) => requestState(this.data.get(id)))),
  );
  readonly readDetail = computed(() => this.detailState()?.value);
  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly loading = computed(() => this.detailState()?.loading ?? true);
  readonly error = computed(() => this.detailState()?.error ?? '');
  readonly selectedTab = signal('Overview');
  private readonly selectedTab$ = toObservable(this.selectedTab);
  readonly documentsPageChanges = new Subject<number>();
  readonly documentsSort = signal<TableSort>({});
  readonly documentsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.documentsSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Documents'].includes(tab)),
          take(1),
          switchMap(() =>
            this.documentsPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.documents(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly fuelsPageChanges = new Subject<number>();
  readonly fuelsSort = signal<TableSort>({});
  readonly fuelsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.fuelsSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Fuel'].includes(tab)),
          take(1),
          switchMap(() =>
            this.fuelsPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.fuel(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly tripsPageChanges = new Subject<number>();
  readonly tripsSort = signal<TableSort>({});
  readonly tripsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.tripsSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Trips'].includes(tab)),
          take(1),
          switchMap(() =>
            this.tripsPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.trips(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly loadsPageChanges = new Subject<number>();
  readonly loadsSort = signal<TableSort>({});
  readonly loadsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.loadsSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Loads'].includes(tab)),
          take(1),
          switchMap(() =>
            this.loadsPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.loads(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly expensesPageChanges = new Subject<number>();
  readonly expensesSort = signal<TableSort>({});
  readonly expensesState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.expensesSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Expenses'].includes(tab)),
          take(1),
          switchMap(() =>
            this.expensesPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.expenses(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly maintenancePageChanges = new Subject<number>();
  readonly maintenanceSort = signal<TableSort>({});
  readonly maintenanceState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.maintenanceSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Maintenance'].includes(tab)),
          take(1),
          switchMap(() =>
            this.maintenancePageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.maintenance(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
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
  readonly readTrailers = computed(
    () =>
      this.readDetail()?.trip_truck?.flatMap((trip) => (trip.trailer ? [trip.trailer] : [])) ?? [],
  );
  readonly readTrips = computed<Trip[]>(() => (this.tripsState()?.value?.data ?? []) as Trip[]);
  readonly readTrucks = computed<Truck[]>(() => (this.readDetail() ? [this.readDetail()!] : []));
  readEntityFinance(kind: 'truck' | 'trailer' | 'driver', id: string) {
    return financialSummary(this.financials()[kind + ':' + id]);
  }

  a = inject(ActionsService);
  router = inject(Router);
  route = inject(ActivatedRoute);
  params = toSignal(this.route.paramMap);
  truck = computed(() =>
    this.readTrucks()
      .map((row) => truckRow(row, this.financials()))
      .find((truck) => truck.id === this.readDetail()?.id),
  );
  loads = computed(() => 
    this.readLoads().map(loadView)
);
  expenses = computed(() =>
    this.readExpenses()
      .filter((e) => e.truckId === this.truck()?.id)
      .map(expenseRow),
  );
  fuel = computed(() =>
    this.readFuels()
      .filter((f) => f.truckId === this.truck()?.id)
      .map((f) => fuelRow(f)),
  );
  maintenance = computed(() =>
    this.readMaintenance()
      .filter((e) => e.truckId === this.truck()?.id)
      .map((m) => maintenanceRow(m)),
  );
  documents = computed(() => this.readDocuments());
  trips = computed(() =>
    this.readTrips()
      .filter((t) => t.truckId === this.truck()?.id)
      .map((t) => tripRow(t, this.tripsState()?.value?.financials ?? {})),
  );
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
