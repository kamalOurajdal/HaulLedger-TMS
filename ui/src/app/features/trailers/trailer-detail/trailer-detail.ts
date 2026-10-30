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
  loadColumns,
  maintenanceColumns,
  tripColumns,
} from '../../../shared/components/domain-columns';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { SHARED } from '../../../shared/components/ui';
import { financialSummary } from '../../../shared/utils/financial-summary';
import { requestState } from '../../../shared/utils/request-state';
import { maintenanceRow, recordLabel, tripRow, expenseRow, loadView } from '../../../shared/utils/view-rows';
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
export class TrailerDetail {
  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('trailers', record);
  }
  readonly recordLabel = recordLabel;
  data = inject(TrailersService);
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
  readonly readLoads = computed<Load[]>(() => (this.loadsState()?.value?.data ?? []) as Load[]);
  readonly readMaintenance = computed<MaintenanceRecord[]>(
    () => (this.maintenanceState()?.value?.data ?? []) as MaintenanceRecord[],
  );
  readonly readTrips = computed<Trip[]>(() => (this.tripsState()?.value?.data ?? []) as Trip[]);
  readEntityFinance(kind: 'truck' | 'trailer' | 'driver', id: string) {
    return financialSummary(this.financials()[kind + ':' + id]);
  }

  a = inject(ActionsService);
  router = inject(Router);
  route = inject(ActivatedRoute);
  params = toSignal(this.route.paramMap);
  trailer = this.readDetail;
  trip = computed(() =>
    this.trailer()?.trip_trailer?.find((candidate) =>
      ['IN_PROGRESS', 'DISPATCHED'].includes(candidate.status),
    ),
  );
  finance = computed(() =>
    this.trailer() ? this.readEntityFinance('trailer', this.trailer()!.id) : null,
  );
  loads = computed(() => this.readLoads().map(loadView));
  expenses = computed(() =>
    this.readExpenses()
      .filter((expense) => expense.trailerId === this.trailer()?.id)
      .map(expenseRow),
  );
  maintenance = computed(() =>
    this.readMaintenance()
      .filter((entry) => entry.trailerId === this.trailer()?.id)
      .map((entry) => maintenanceRow(entry)),
  );
  documents = computed(() => this.readDocuments());
  trips = computed(() =>
    this.readTrips()
      .filter((trip) => trip.trailerId === this.trailer()?.id)
      .map((trip) => tripRow(trip, this.tripsState()?.value?.financials ?? {})),
  );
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
