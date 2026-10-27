import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import {
  DRIVER_STATUSES,
  ENGAGEMENT_TYPES,
  SALARY_PERIODS,
} from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { PAY_METHOD_LABELS } from '../../../core/utils/driver';
import { ApiRecord } from '../../../data-access/http/api-types';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields, FormSection, options } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { compact, decimalString, iso } from '../../../shared/forms/input-values';
import { requestState } from '../../../shared/utils/request-state';
import { PerDiemsService } from '../../per-diems/per-diems.service';
import {
  DriverPerDiemPolicyForm,
  driverPolicyGroup,
  driverPolicyValue,
} from '../../per-diems/policy-forms';
import {
  CreateDriverInput,
  Driver,
  DriverDefaults,
  DriverPayMethod,
  DriverStatus,
} from '../drivers.models';
import { DriversService } from '../drivers.service';

@Component({
  selector: 'app-driver-form',
  imports: [
    LoadingSkeleton,
    ErrorState,
    CommonModule,
    FormFields,
    FormShell,
    DriverPerDiemPolicyForm,
  ],
  templateUrl: './driver-form.html',
})
export class DriverForm {
  readonly canManage = computed(() =>
    ['OWNER', 'ADMIN', 'ACCOUNTANT'].includes(this.auth.user()?.role ?? ''),
  );
  private readonly commandDestroy = inject(DestroyRef);
  policyStore = inject(PerDiemsService);
  private readonly dialogActions = inject(ActionsService);
  data = inject(DriversService);
  readonly editRecord = this.dialogActions.title().startsWith('Edit ')
    ? toSignal(requestState(this.data.get(this.dialogActions.context)))
    : undefined;
  readonly initializing = computed(() => this.editRecord?.()?.loading ?? false);
  readonly initializationError = computed(() => this.editRecord?.()?.error ?? '');
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  readonly financials = computed<Record<string, ApiRecord>>(
    () => this.editRecord?.()?.value?.financials ?? {},
  );
  readonly readDrivers = computed<Driver[]>(() =>
    this.editRecord?.()?.value ? [this.editRecord?.()?.value as Driver] : [],
  );
  readonly readDriverDefaults = computed<DriverDefaults>(() => ({
    defaultReimbursementPercent: this.auth.company()?.defaultReimbursementPercent ?? '100',
    defaultDeductionPercent: this.auth.company()?.defaultDeductionPercent ?? '100',
    complianceWarningDays: this.auth.company()?.complianceWarningDays ?? 60,
  }));
  readGetDriver(id: string) {
    return this.readDrivers().find((d) => d.id === id);
  }

  actions = inject(ActionsService);
  private readonly policyBuilder = inject(FormBuilder);
  fb = this.policyBuilder.nonNullable;
  existing = this.readGetDriver(this.actions.context);
  d = this.existing;
  defaults = this.readDriverDefaults();
  form = this.fb.group({
    firstName: [this.d?.firstName || '', Validators.required],
    lastName: [this.d?.lastName || '', Validators.required],
    phone: [this.d?.phone || ''],
    email: [this.d?.email || '', Validators.email],
    employeeNumber: [this.d?.employeeNumber || ''],
    engagementType: [this.d?.engagementType || 'EMPLOYEE', Validators.required],
    status: [this.d?.status || 'ACTIVE', Validators.required],
    hireDate: [this.dateValue(this.d?.hireDate)],
    cdlNumber: [this.d?.cdlNumber || ''],
    cdlState: [this.d?.cdlState || ''],
    cdlExpiration: [this.dateValue(this.d?.cdlExpiration)],
    medicalCardExpiration: [this.dateValue(this.d?.medicalCardExpiration)],
    defaultPayMethod: [this.d?.defaultPayMethod || 'PER_MILE'],
    defaultPayRate: [Number(this.d?.defaultPayRate ?? 0.65), Validators.min(0)],
    salaryPeriod: [this.d?.salaryPeriod || 'WEEKLY'],
    perDiemConfig: driverPolicyGroup(inject(FormBuilder), this.d?.perDiemConfig ?? undefined),
    defaultReimbursementPercent: [
      Number(this.d?.defaultReimbursementPercent ?? this.defaults.defaultReimbursementPercent),
      [Validators.min(0), Validators.max(100)],
    ],
    defaultDeductionPercent: [
      Number(this.d?.defaultDeductionPercent ?? this.defaults.defaultDeductionPercent),
      [Validators.min(0), Validators.max(100)],
    ],
    notes: [this.d?.notes || ''],
  });
  sections: FormSection[] = [
    {
      label: 'Basic',
      fields: [
        { key: 'firstName', label: 'First name', required: true },
        { key: 'lastName', label: 'Last name', required: true },
        { key: 'phone', label: 'Phone' },
        { key: 'email', label: 'Email', type: 'email' },
        { key: 'employeeNumber', label: 'Employee ID' },
        {
          key: 'engagementType',
          label: 'Engagement type',
          type: 'select',
          required: true,
          options: options([...ENGAGEMENT_TYPES]),
        },
        {
          key: 'status',
          label: 'Status',
          type: 'select',
          required: true,
          options: options([...DRIVER_STATUSES]),
        },
        { key: 'hireDate', label: 'Hire date', type: 'date' },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
    {
      label: 'License & Compliance',
      fields: [
        { key: 'cdlNumber', label: 'CDL number' },
        { key: 'cdlState', label: 'CDL state' },
        { key: 'cdlExpiration', label: 'CDL expiration', type: 'date' },
        { key: 'medicalCardExpiration', label: 'Medical card expiration', type: 'date' },
      ],
    },
    {
      label: 'Pay & Defaults',
      controls: [
        'defaultPayMethod',
        'defaultPayRate',
        'salaryPeriod',
        'perDiemConfig',
        'defaultReimbursementPercent',
        'defaultDeductionPercent',
      ],
      fields: [
        {
          key: 'defaultPayMethod',
          label: 'Pay method',
          type: 'select',
          options: Object.entries(PAY_METHOD_LABELS).map(([value, label]) => ({ value, label })),
        },
        { key: 'defaultPayRate', label: 'Pay rate', type: 'number', min: 0 },
        {
          key: 'salaryPeriod',
          label: 'Salary period',
          type: 'select',
          options: options([...SALARY_PERIODS]),
        },
        {
          key: 'defaultReimbursementPercent',
          label: 'Default reimbursement (%)',
          type: 'number',
          min: 0,
          max: 100,
        },
        {
          key: 'defaultDeductionPercent',
          label: 'Default deduction (%)',
          type: 'number',
          min: 0,
          max: 100,
        },
      ],
    },
  ];
  wizard = new FormWorkflow(this.form, this.sections, this.actions);
  private dateValue(value?: string | null): Date | null {
    if (!value) return null;
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  private dateString(value: unknown) {
    if (value instanceof Date) {
      return [
        value.getFullYear(),
        String(value.getMonth() + 1).padStart(2, '0'),
        String(value.getDate()).padStart(2, '0'),
      ].join('-');
    }
    return String(value ?? '');
  }
  save() {
    return this.wizard.submit(async () => {
      const v = this.form.getRawValue();
      if (v.defaultPayMethod === 'PERCENTAGE' && v.defaultPayRate > 100)
        throw Error('Percentage pay must be from 0 to 100.');
      const row: CreateDriverInput = compact({
        ...v,
        firstName: v.firstName.trim(),
        lastName: v.lastName.trim(),
        engagementType: v.engagementType as CreateDriverInput['engagementType'],
        status: v.status as DriverStatus,
        hireDate: iso(this.dateString(v.hireDate)) ?? null,
        cdlExpiration: iso(this.dateString(v.cdlExpiration)) ?? null,
        medicalCardExpiration: iso(this.dateString(v.medicalCardExpiration)) ?? null,
        defaultPayMethod: v.defaultPayMethod as DriverPayMethod,
        defaultPayRate: decimalString(v.defaultPayRate, 4),
        defaultReimbursementPercent: decimalString(v.defaultReimbursementPercent),
        defaultDeductionPercent: decimalString(v.defaultDeductionPercent),
        perDiemConfig: this.canManage() ? driverPolicyValue(v.perDiemConfig) : undefined,
      });
      this.d
        ? await firstValueFrom(
            this.data.updateDriver(this.d.id, row).pipe(takeUntilDestroyed(this.commandDestroy)),
          )
        : await firstValueFrom(
            this.data.createDriver(row).pipe(takeUntilDestroyed(this.commandDestroy)),
          );
    }, 'Driver saved.');
  }
  private readonly hydrate = effect(() => {
    const record = this.editRecord?.()?.value;
    if (record) {
      this.existing = record;
      this.d = record;
      this.form.patchValue({
        ...record,
        hireDate: this.dateValue(record.hireDate),
        cdlExpiration: this.dateValue(record.cdlExpiration),
        medicalCardExpiration: this.dateValue(record.medicalCardExpiration),
        defaultPayRate: Number(record.defaultPayRate ?? 0),
        defaultReimbursementPercent: Number(record.defaultReimbursementPercent ?? 100),
        defaultDeductionPercent: Number(record.defaultDeductionPercent ?? 100),
      } as unknown as Parameters<typeof this.form.patchValue>[0]);
      this.form.setControl(
        'perDiemConfig',
        driverPolicyGroup(this.policyBuilder, record.perDiemConfig ?? undefined),
      );
      this.form.markAsPristine();
    }
  });
}
