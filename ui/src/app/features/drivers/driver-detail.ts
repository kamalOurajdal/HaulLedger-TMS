import { PerDiemPanel } from '../per-diems/per-diem-panel';
import { DriverPerDiemSummary } from '../per-diems/policy-summary';
import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { TabsModule } from 'primeng/tabs';
import { MenuItem } from 'primeng/api';
import { ActionsService } from '../../core/services/actions.service';
import { WorkspaceService } from '../../core/services/workspace.service';
import { SHARED } from '../../shared/components/ui';
import { DataTable, Column } from '../../shared/components/data-table';
import { LoadTable } from '../../shared/components/load-table';
import { tripColumns } from '../../shared/components/domain-columns';
import { tripRow } from '../../shared/utils/view-rows';
import {
  daysUntil,
  driverCompliance,
  ENDORSEMENT_LABELS,
  expirationLabel,
  expirationStatus,
  formatPayConfig,
  PAY_METHOD_LABELS,
} from '../../core/utils/driver';

@Component({
  selector: 'app-driver-detail',
  imports: [PerDiemPanel, DriverPerDiemSummary,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    MenuModule,
    TabsModule,
    ...SHARED,
    DataTable,
    LoadTable,
  ],
  templateUrl: './driver-detail.html',
})
export class DriverDetail {
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  driver = computed(() => this.data.getDriver(this.params()?.get('id') || ''));
  assignment = computed(() => {
    const driver = this.driver();
    if (!driver) return null;
    const trip = this.data.getActiveTripForDriver(driver.id);
    if (!trip) return null;
    return {
      trip,
      truck: this.data.label(trip.truckId, 'truck'),
      trailer: this.data.label(trip.trailerId, 'trailer'),
    };
  });
  available = computed(() => {
    const driver = this.driver();
    return driver ? this.data.isDriverAvailable(driver.id) : false;
  });
  stats = computed(() => {
    const driver = this.driver();
    return driver ? this.data.driverMonthStats(driver.id) : null;
  });
  period = computed(() => {
    const driver = this.driver();
    return driver ? this.data.driverCurrentPeriod(driver.id) : null;
  });
  compliance = computed(() => {
    const driver = this.driver();
    return driver
      ? driverCompliance(driver, this.data.driverDefaults().complianceWarningDays)
      : null;
  });
  licenseStatus = computed(() =>
    expirationStatus(
      this.driver()?.license?.expirationDate,
      this.data.driverDefaults().complianceWarningDays,
    ),
  );
  medicalStatus = computed(() =>
    expirationStatus(
      this.driver()?.license?.medicalCardExpiration,
      this.data.driverDefaults().complianceWarningDays,
    ),
  );
  trips = computed(() =>
    this.data.getDriverTrips(this.driver()?.id || '').map((trip) => tripRow(this.data, trip)),
  );
  loads = computed(() => this.data.getDriverLoads(this.driver()?.id || ''));
  expenses = computed(() =>
    this.data.getDriverExpenses(this.driver()?.id || '').map((expense) => ({
      ...expense,
      adjustment:
        expense.driverAdjustmentType === 'REIMBURSE'
          ? `Reimburse ${expense.driverAdjustmentPercent}%`
          : expense.driverAdjustmentType === 'DEDUCT'
            ? `Deduct ${expense.driverAdjustmentPercent}%`
            : 'No adjustment',
    })),
  );
  settlements = computed(() =>
    this.data.getDriverSettlements(this.driver()?.id || '').map((row) => ({
      ...row,
      period: `${row.periodStart} → ${row.periodEnd}`,
    })),
  );

  documents = computed(() =>
    this.data.getDriverDocuments(this.driver()?.id || '').map((row) => ({
      ...row,
      expiration: row.expirationDate || '',
      status: expirationLabel(
        expirationStatus(row.expirationDate, this.data.driverDefaults().complianceWarningDays),
      ),
    })),
  );
  activity = computed(() => this.data.driverActivity(this.driver()?.id || ''));
  endorsementLabels = computed(() =>
    (this.driver()?.license?.endorsements || []).map((item) => ENDORSEMENT_LABELS[item]).join(', '),
  );
  moreItems: MenuItem[] = [
    { label: 'Upload Document', command: () => this.a.open('Upload Document') },
    { label: 'Add Fuel', command: () => this.a.open('Add Fuel', this.driver()?.id) },
  ];
  tripColumns = tripColumns;
  expenseColumns: Column[] = [
    { field: 'date', label: 'Date', type: 'date' },
    { field: 'category', label: 'Category' },
    { field: 'vendor', label: 'Vendor' },
    { field: 'trip', idField: 'tripId', label: 'Trip', type: 'link', route: '/trips' },
    { field: 'load', idField: 'loadId', label: 'Load', type: 'link', route: '/loads' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'paidByType', label: 'Paid by', type: 'status' },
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
    { field: 'name', label: 'File' },
    { field: 'expiration', label: 'Expiration', type: 'date' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  loadColumnsNote = 'Driver assignment came from Trip.';
  PAY_METHOD_LABELS = PAY_METHOD_LABELS;
  ENDORSEMENT_LABELS = ENDORSEMENT_LABELS;
  formatPayConfig = formatPayConfig;
  expirationLabel = expirationLabel;
  daysUntil = daysUntil;
  homeLocation(driver: { homeLocation?: { city?: string; state?: string } }) {
    return (
      [driver.homeLocation?.city, driver.homeLocation?.state].filter((part) => part).join(', ') ||
      '—'
    );
  }
}
