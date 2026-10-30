import { LifecycleActionsService } from '../../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../../domain/models/lifecycle';
import { DetailLoading } from '../../detail-loading';
import { TableSort } from '../../../shared/components/table-sorting';
import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { TabsModule } from 'primeng/tabs';
import { Subject, combineLatest, filter, startWith, switchMap, take } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import {
  PAY_METHOD_LABELS,
  daysUntil,
  driverCompliance,
  expirationLabel,
  expirationStatus,
  formatPayConfig,
} from '../../../core/utils/driver';
import { Column, DataTable } from '../../../shared/components/data-table';
import { loadColumns, tripColumns } from '../../../shared/components/domain-columns';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { SHARED } from '../../../shared/components/ui';
import { requestState } from '../../../shared/utils/request-state';
import { recordLabel, tripRow, expenseRow, loadView } from '../../../shared/utils/view-rows';
import { DocumentRecord } from '../../documents/documents.models';
import { Expense } from '../../expenses/expenses.models';
import { Load } from '../../loads/loads.models';
import { PerDiemPanel } from '../../per-diems/per-diem-panel/per-diem-panel';
import { DriverPerDiemSummary } from '../../per-diems/policy-summary/policy-summary';
import { DriverSettlement } from '../../settlements/settlements.models';
import { Trip } from '../../trips/trips.models';
import { Driver, DriverDefaults } from '../drivers.models';
import { DriversService } from '../drivers.service';
import { AppRessource } from '../../../core/config/domain-options';

@Component({
  selector: 'app-driver-detail',
  imports: [
    DetailLoading,
    RemotePageState,
    PerDiemPanel,
    DriverPerDiemSummary,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    MenuModule,
    TabsModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './driver-detail.html',
})
export class DriverDetail {
  readonly lifecycleActions = inject(LifecycleActionsService);
  driverMenuItems(record: LifecycleRecord) {
    return [...this.moreItems, ...this.lifecycleActions.menuItems('drivers', record)];
  }
  readonly recordLabel = recordLabel;
  data = inject(DriversService);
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
          filter((tab) => ['Trips', 'Activity'].includes(tab)),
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
  readonly settlementsPageChanges = new Subject<number>();
  readonly settlementsSort = signal<TableSort>({});
  readonly settlementsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.settlementsSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Pay & Settlements'].includes(tab)),
          take(1),
          switchMap(() =>
            this.settlementsPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.settlements(id, page, { ...sort }))),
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
  readonly perDiemsQueries = new Subject<Record<string, unknown>>();
  readonly perDiemsPageChanges = new Subject<number>();
  readonly perDiemsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
    ]).pipe(
      switchMap(([id]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Per Diems'].includes(tab)),
          take(1),
          switchMap(() =>
            this.perDiemsQueries.pipe(
              startWith({ page: 1 } as Record<string, unknown>),
              switchMap((query) =>
                requestState(this.data.perDiems(id, Number(query['page'] ?? 1), query)),
              ),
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
  readonly readDocuments = computed<DocumentRecord[]>(
    () => (this.documentsState()?.value?.data ?? []) as DocumentRecord[],
  );
  readonly readDrivers = computed<Driver[]>(() => (this.readDetail() ? [this.readDetail()!] : []));
  readonly readExpenses = computed<Expense[]>(
    () => (this.expensesState()?.value?.data ?? []) as Expense[],
  );
  readonly readLoads = computed<Load[]>(() => (this.loadsState()?.value?.data ?? []) as Load[]);
  readonly readSettlements = computed<DriverSettlement[]>(
    () => (this.settlementsState()?.value?.data ?? []) as DriverSettlement[],
  );
  readonly readTrips = computed<Trip[]>(() => (this.tripsState()?.value?.data ?? []) as Trip[]);
  readDriverActivity(id: string) {
    return this.readGetDriverTrips(id).map((t) => ({
      date: t.createdAt,
      title: 'Trip ' + t.tripNumber,
      detail: this.recordLabel(t.truck),
      icon: 'pi-directions',
    }));
  }
  readDriverCurrentPeriod(id: string) {
    const row = this.financials()['driver-period:' + id] ?? {};
    return {
      loadPay: Number(row['loadPay'] ?? 0),
      reimbursements: Number(row['reimbursements'] ?? 0),
      perDiem: Number(row['perDiem'] ?? 0),
      bonuses: Number(row['bonuses'] ?? 0),
      deductions: Number(row['deductions'] ?? 0),
      estimatedNet: Number(row['estimatedNet'] ?? 0),
    };
  }
  readonly readDriverDefaults = computed<DriverDefaults>(() => ({
    defaultReimbursementPercent: this.auth.company()?.defaultReimbursementPercent ?? '100',
    defaultDeductionPercent: this.auth.company()?.defaultDeductionPercent ?? '100',
    complianceWarningDays: this.auth.company()?.complianceWarningDays ?? 60,
  }));
  readDriverMonthStats(id: string) {
    const row = this.financials()['driver-stats:' + id] ?? {};
    return {
      trips: Number(row['trips'] ?? 0),
      loads: Number(row['loads'] ?? 0),
      miles: Number(row['miles'] ?? 0),
      grossPay: Number(row['grossPay'] ?? 0),
      reimbursements: Number(row['reimbursements'] ?? 0),
      deductions: Number(row['deductions'] ?? 0),
      perDiem: Number(row['perDiem'] ?? 0),
    };
  }
  readExpenseAdjustment(expense: { id: string }) {
    return this.readExpenses()
      .find((e) => e.id === expense.id)
      ?.driverExpenseAdjustment_expense?.find((a) => a.type !== 'NONE');
  }
  readGetActiveTripForDriver(id: string) {
    return this.readDrivers()
      .find((d) => d.id === id)
      ?.trip_driver?.find((t) => ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'].includes(t.status));
  }
  readGetDriver(id: string) {
    return this.readDrivers().find((d) => d.id === id);
  }
  readGetDriverExpenses(id: string) {
    return this.readExpenses().filter((e) => e.driverId === id);
  }
  readGetDriverSettlements(id: string) {
    return this.readSettlements().filter((s) => s.driverId === id);
  }
  readGetDriverTrips(id: string) {
    return this.readTrips().filter((t) => t.driverId === id);
  }
  readIsDriverAvailable(id: string) {
    return (
      this.readDrivers().find((d) => d.id === id)?.status === 'ACTIVE' &&
      !this.readGetActiveTripForDriver(id)
    );
  }

  a = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  driver = computed(() => this.readGetDriver(this.params()?.get('id') || ''));
  assignment = computed(() => {
    const driver = this.driver();
    if (!driver) return null;
    const trip = this.readGetActiveTripForDriver(driver.id);
    if (!trip) return null;
    return {
      trip,
      truck: this.recordLabel(trip.truck),
      trailer: this.recordLabel(trip.trailer),
    };
  });
  available = computed(() => {
    const driver = this.driver();
    return driver ? this.readIsDriverAvailable(driver.id) : false;
  });
  stats = computed(() => {
    const driver = this.driver();
    return driver ? this.readDriverMonthStats(driver.id) : null;
  });
  period = computed(() => {
    const driver = this.driver();
    return driver ? this.readDriverCurrentPeriod(driver.id) : null;
  });
  compliance = computed(() => {
    const driver = this.driver();
    return driver
      ? driverCompliance(driver, this.readDriverDefaults().complianceWarningDays)
      : null;
  });
  licenseStatus = computed(() =>
    expirationStatus(this.driver()?.cdlExpiration, this.readDriverDefaults().complianceWarningDays),
  );
  medicalStatus = computed(() =>
    expirationStatus(
      this.driver()?.medicalCardExpiration,
      this.readDriverDefaults().complianceWarningDays,
    ),
  );
  trips = computed(() =>
    this.readGetDriverTrips(this.driver()?.id || '').map((trip) =>
      tripRow(trip, this.tripsState()?.value?.financials ?? {}),
    ),
  );
  loads = computed(() => this.readLoads().map(loadView));
  expenses = computed(() =>
    this.readGetDriverExpenses(this.driver()?.id || '')
      .map((expense) => ({
        ...expense,
        adjustment:
          this.readExpenseAdjustment(expense)?.type === 'REIMBURSE'
            ? `Reimburse ${this.readExpenseAdjustment(expense)?.percentage}%`
            : this.readExpenseAdjustment(expense)?.type === 'DEDUCT'
              ? `Deduct ${this.readExpenseAdjustment(expense)?.percentage}%`
              : 'No adjustment',
      }))
      .map(expenseRow),
  );
  settlements = computed(() =>
    this.readGetDriverSettlements(this.driver()?.id || '').map((row) => ({
      ...row,
      period: `${row.periodStart} → ${row.periodEnd}`,
    })),
  );

  documents = computed(() => this.readDocuments());
  activity = computed(() => this.readDriverActivity(this.driver()?.id || ''));
  moreItems: MenuItem[] = [
    { label: 'Upload Document', command: () => this.a.open('Upload Document') },
    {
      label: 'Add Fuel',
      command: () =>
        this.a.open('Add Fuel', this.driver()?.id, { driverId: this.driver()?.id ?? '' }),
    },
  ];
  tripColumns = tripColumns;
  loadColumns =loadColumns;
  expenseColumns: Column[] = [
    { field: 'date', label: 'Date', type: 'date' },
    { field: 'category', label: 'Category' },
    { field: 'vendor', label: 'Vendor' },
    { field: 'trip', idField: 'tripId', label: 'Trip', type: 'link', route: '/trips' },
    { field: 'load', idField: 'loadId', label: 'Load', type: 'link', route: '/loads' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'paidBy', label: 'Paid by', type: 'status' },
    { field: 'adjustment', label: 'Driver adjustment' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  settlementColumns: Column[] = [
    {
      field: 'settlementNumber',
      idField: 'id',
      label: 'Settlement #',
      type: 'link',
      route: '/settlements',
    },
    { field: 'period', label: 'Period' },
    { field: 'grossPay', label: 'Gross pay', type: 'money' },
    { field: 'reimbursements', label: 'Reimbursements', type: 'money' },
    { field: 'perDiem', label: 'Per diem', type: 'money' },
    { field: 'deductions', label: 'Deductions', type: 'money' },
    { field: 'netPay', label: 'Net pay', type: 'money' },
    { field: 'status', label: 'Status', type: 'status' },
    { field: 'paidDate', label: 'Paid date', type: 'date' },
  ];

  documentColumns: Column[] = [
    { field: 'type', label: 'Document type' },
    { field: 'fileName', label: 'File' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  loadColumnsNote = 'Driver assignment came from Trip.';
  PAY_METHOD_LABELS = PAY_METHOD_LABELS;
  formatPayConfig = formatPayConfig;
  expirationLabel = expirationLabel;
  daysUntil = daysUntil;
}
