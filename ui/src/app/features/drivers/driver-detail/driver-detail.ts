import { FormMode } from '../../../shared/forms/form-dialog-data';
import { ExpenseForm } from '../../expenses/expense-form/expense-form';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { DividerModule } from 'primeng/divider';
import { MessageModule } from 'primeng/message';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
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
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { recordLabel } from '../../../shared/utils/record-label';
import { DetailLoading } from '../../detail-loading';
import { DocumentsTable } from '../../documents/documents-table';
import { ExpensesTable } from '../../expenses/expenses-table';
import { LoadsTable } from '../../loads/loads-table';
import { PerDiemsTable } from '../../per-diems/per-diems-table';
import { PerDiemForm } from '../../per-diems/per-diem-form/per-diem-form';
import { DriverPerDiemSummary } from '../../per-diems/policy-summary/policy-summary';
import { SettlementsTable } from '../../settlements/settlements-table';
import { TripsTable } from '../../trips/trips-table';
import { DriversActions } from '../drivers-actions';
import { Driver, DriverDefaults } from '../drivers.models';
import { DriversService } from '../drivers.service';

@Component({
  providers: [DriversActions],
  selector: 'app-driver-detail',
  imports: [
    TripsTable,
    SettlementsTable,
    PerDiemsTable,
    LoadsTable,
    ExpensesTable,
    DocumentsTable,

    DialogModule,
    DetailLoading,
    DriverPerDiemSummary,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    ...SHARED,

    MessageModule,
    CardModule,
    DividerModule,
    TagModule,
  ],
  templateUrl: './driver-detail.html',
})
export class DriverDetail extends ResourceDetailBase<Driver, DriversService> {
  readonly ExpenseForm = ExpenseForm;
  readonly FormMode = FormMode;
  readonly PerDiemForm = PerDiemForm;
  readonly rowActions = inject(DriversActions);
  readonly driversTableActions = this.rowActions.driversTableActions;

  addPerDiem(driverId: string) {
    this.actionService.show(PerDiemForm, {
      header: 'Add Per Diem',
      data: { mode: FormMode.Create, values: { driverId } },
    });
  }

  constructor() {
    super(AppRessource.DRIVERS, inject(DriversService));
  }

  readonly recordLabel = recordLabel;
  appResource = AppRessource;
  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly selectedTab = signal('Overview');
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
  loadColumnsNote = 'Driver assignment came from Trip.';
  PAY_METHOD_LABELS = PAY_METHOD_LABELS;
  formatPayConfig = formatPayConfig;
  expirationLabel = expirationLabel;
  daysUntil = daysUntil;

  readonly commands = inject(ActionsService);
}
