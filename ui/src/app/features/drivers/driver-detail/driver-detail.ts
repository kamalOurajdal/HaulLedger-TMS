import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { createDetailTabState } from '../../../shared/utils/detail-tab-state';
import { LifecycleRecord } from '../../../domain/models/lifecycle';
import { DetailLoading } from '../../detail-loading';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { TabsModule } from 'primeng/tabs';
import { Subject, combineLatest, filter, startWith, switchMap, take } from 'rxjs';
import {
  PAY_METHOD_LABELS,
  daysUntil,
  driverCompliance,
  expirationLabel,
  expirationStatus,
  formatPayConfig,
} from '../../../core/utils/driver';
import { Column, DataTable } from '../../../shared/components/data-table';
import {
  expenseColumns,
  loadColumns,
  tripColumns,
} from '../../../shared/components/domain-columns';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { SHARED } from '../../../shared/components/ui';
import { requestState } from '../../../shared/utils/request-state';
import { recordLabel } from '../../../shared/utils/record-label';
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
import { MessageModule } from 'primeng/message';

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
    MessageModule,
  ],
  templateUrl: './driver-detail.html',
})
export class DriverDetail extends ResourceDetailBase<Driver, DriversService> {
  constructor() {
    super(AppRessource.DRIVERS, inject(DriversService));
  }

  driverMenuItems(record: LifecycleRecord) {
    return [...this.moreItems, ...this.lifecycleActions.menuItems('drivers', record)];
  }
  readonly recordLabel = recordLabel;
  appResource = AppRessource;
  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly selectedTab = signal('Overview');
  private readonly selectedTab$ = toObservable(this.selectedTab);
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
    tab: ['Trips', 'Activity'],
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.trips(id, page, { ...sort }),
  });
  readonly tripsState = this.tripsTab.state;
  readonly tripsPageChanges = this.tripsTab.pageChanges;
  readonly tripsSort = this.tripsTab.sort;
  private readonly settlementsTab = createDetailTabState({
    tab: 'Pay & Settlements',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.settlements(id, page, { ...sort }),
  });
  readonly settlementsState = this.settlementsTab.state;
  readonly settlementsPageChanges = this.settlementsTab.pageChanges;
  readonly settlementsSort = this.settlementsTab.sort;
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
  readonly perDiemsQueries = new Subject<Record<string, unknown>>();
  readonly perDiemsPageChanges = new Subject<number>();
  readonly perDiemsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      toObservable(this.auth.company),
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
  readonly readDocuments = computed<DocumentRecord[]>(
    () => (this.documentsState()?.value?.data ?? []) as DocumentRecord[],
  );
  readonly readExpenses = computed<Expense[]>(
    () => (this.expensesState()?.value?.data ?? []) as Expense[],
  );
  readonly readLoads = computed<Load[]>(() => (this.loadsState()?.value?.data ?? []) as Load[]);
  readonly readSettlements = computed<DriverSettlement[]>(
    () => (this.settlementsState()?.value?.data ?? []) as DriverSettlement[],
  );
  readonly readTrips = computed<Trip[]>(() => (this.tripsState()?.value?.data ?? []) as Trip[]);
  readDriverActivity() {
    return this.readTrips().map((t) => ({
      date: t.createdAt,
      title: 'Trip ' + t.tripNumber,
      detail: this.recordLabel(t.truck),
      icon: 'pi-directions',
    }));
  }
  readDriverCurrentPeriod() {
    const row = this.financials()['period'] ?? {};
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
  readDriverMonthStats() {
    const row = this.financials()['stats'] ?? {};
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
  readonly a = this.actionService;
  driver = this.readDetail;
  assignment = computed(() => {
    const driver = this.driver();
    if (!driver) return null;
    const trip = driver.currentTrip;
    if (!trip) return null;
    return {
      trip,
      truck: this.recordLabel(trip.truck),
      trailer: this.recordLabel(trip.trailer),
    };
  });
  available = computed(() => {
    const driver = this.driver();
    return driver?.status === 'ACTIVE' && !driver.currentTrip;
  });
  stats = computed(() => {
    const driver = this.driver();
    return driver ? this.readDriverMonthStats() : null;
  });
  period = computed(() => {
    const driver = this.driver();
    return driver ? this.readDriverCurrentPeriod() : null;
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
  trips = this.readTrips;
  loads = computed(() => this.readLoads());
  expenses = computed(() =>
    this.readExpenses().map((expense) => {
      const adjustment = expense.driverExpenseAdjustment_expense?.find((a) => a.type !== 'NONE');
      return {
        ...expense,
        adjustment:
          adjustment?.type === 'REIMBURSE'
            ? `Reimburse ${adjustment.percentage}%`
            : adjustment?.type === 'DEDUCT'
              ? `Deduct ${adjustment.percentage}%`
              : 'No adjustment',
      };
    }),
  );
  settlements = computed(() =>
    this.readSettlements().map((row) => ({
      ...row,
      period: `${row.periodStart} → ${row.periodEnd}`,
    })),
  );

  documents = computed(() => this.readDocuments());
  activity = computed(() => this.readDriverActivity());
  moreItems: MenuItem[] = [
    { label: 'Upload Document', command: () => this.a.open('Upload Document') },
    {
      label: 'Add Fuel',
      command: () =>
        this.a.open('Add Fuel', this.driver()?.id, { driverId: this.driver()?.id ?? '' }),
    },
  ];
  tripColumns = tripColumns;
  loadColumns = loadColumns;
  expenseColumns: Column[] = [
    ...expenseColumns.filter((column) =>
      ['date', 'category', 'vendor', 'trip', 'amount', 'paidBy'].includes(column.field),
    ),
    { field: 'load', idField: 'loadId', label: 'Load', type: 'link', route: '/loads' },
    { field: 'adjustment', label: 'Driver adjustment' },
    expenseColumns.find((column) => column.field === 'status')!,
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
