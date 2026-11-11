import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { DividerModule } from 'primeng/divider';
import { MessageModule } from 'primeng/message';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import {
  PAY_METHOD_LABELS,
  daysUntil,
  driverCompliance,
  expirationLabel,
  expirationStatus,
  formatPayConfig,
} from '../../../core/utils/driver';
import { ApiClient } from '../../../data-access/http/api-client';
import { RecordAction } from '../../../domain/models/record-state';
import { Column, DataTable, TableAction } from '../../../shared/components/data-table';
import {
  expenseColumns,
  loadColumns,
  perDiemColumns,
  tripColumns,
} from '../../../shared/components/domain-columns';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { HasAccessPipe } from '../../../shared/pipes/has-access.pipe';
import { createDetailTabState } from '../../../shared/utils/detail-tab-state';
import { recordLabel } from '../../../shared/utils/record-label';
import { DetailLoading } from '../../detail-loading';
import { DocumentRecord } from '../../documents/documents.models';
import { Expense } from '../../expenses/expenses.models';
import { canAssignLoad, canEditLoad, canInvoiceLoad, canRemoveLoad } from '../../loads/load-rules';
import { Load } from '../../loads/loads.models';
import { LoadsService } from '../../loads/loads.service';
import { PerDiemEntry } from '../../per-diems/per-diems.models';
import { PerDiemsService } from '../../per-diems/per-diems.service';
import { DriverPerDiemSummary } from '../../per-diems/policy-summary/policy-summary';
import { DriverSettlement } from '../../settlements/settlements.models';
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
import { Driver, DriverDefaults } from '../drivers.models';
import { DriversService } from '../drivers.service';

@Component({
  selector: 'app-driver-detail',
  imports: [
    HasAccessPipe,
    TooltipModule,
    TripExecutionDialog,
    DialogModule,
    DetailLoading,
    DriverPerDiemSummary,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    ...SHARED,
    DataTable,
    MessageModule,
    CardModule,
    DividerModule,
    TagModule,
  ],
  templateUrl: './driver-detail.html',
})
export class DriverDetail extends ResourceDetailBase<Driver, DriversService> {
  constructor() {
    super(AppRessource.DRIVERS, inject(DriversService));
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
  private readonly perDiemsTab = createDetailTabState({
    tab: 'Per Diems',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.perDiems(id, page, { ...sort }),
  });
  readonly perDiemsState = this.perDiemsTab.state;
  readonly perDiemsPageChanges = this.perDiemsTab.pageChanges;
  readonly perDiemsSort = this.perDiemsTab.sort;
  readonly perDiemColumns = perDiemColumns.filter((column) => column.field !== 'driver');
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

  readonly driversTableActions: TableAction<Driver>[] = [
    {
      icon: 'pi pi-upload',
      tooltip: 'Upload document',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      onClick: () => this.commands.uploadDocument(),
    },
    {
      icon: 'pi pi-gauge',
      tooltip: 'Add fuel',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Add Fuel', row.id, { driverId: row.id }),
    },
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/drivers', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Driver', row.id),
    },
    {
      icon: 'pi pi-wallet',
      tooltip: 'Create settlement',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Create Settlement', row.id, { driverId: row.id }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.DRIVERS,
          row,
          row.firstName + ' ' + row.lastName,
          RecordAction.DELETE,
        ),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.DRIVERS,
          row,
          row.firstName + ' ' + row.lastName,
          RecordAction.DEACTIVATE,
        ),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.DRIVERS,
          row,
          row.firstName + ' ' + row.lastName,
          RecordAction.ACTIVATE,
        ),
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

  readonly perDiemsTableActions: TableAction<PerDiemEntry>[] = [
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'SUGGESTED' && !row.settlementId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Per Diem', row.id),
    },
    {
      icon: 'pi pi-check',
      tooltip: 'Approve',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'SUGGESTED' && !row.settlementId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.confirmFor(
          AppRessource.PER_DIEMS,
          `Approve the per diem for ${row.date.slice(0, 10)}?`,
          () => this.commands.mutate(this.perDiemData.approve([row.id]), 'Per diem approved.'),
        ),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.PER_DIEMS, row, 'PerDiemEntry', RecordAction.DELETE),
    },
  ];

  readonly settlementsTableActions: TableAction<DriverSettlement>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/settlements', row.id]),
    },
    {
      icon: 'pi pi-check',
      tooltip: 'Approve',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'DRAFT',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.confirmFor(AppRessource.SETTLEMENTS, 'Approve this settlement?', () =>
          this.commands.mutate(
            this.actionApi.post(`settlements/${row.id}/approve`, {}),
            'Settlement approved.',
          ),
        ),
    },
    {
      icon: 'pi pi-dollar',
      tooltip: 'Mark paid',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'APPROVED',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.confirmFor(AppRessource.SETTLEMENTS, 'Mark paid this settlement?', () =>
          this.commands.mutate(
            this.actionApi.post(`settlements/${row.id}/pay`, {
              paidDate: new Date().toISOString(),
            }),
            'Settlement marked paid. No funds were transferred.',
          ),
        ),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.SETTLEMENTS,
          row,
          row.settlementNumber,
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

  private readonly perDiemData = inject(PerDiemsService);
}
