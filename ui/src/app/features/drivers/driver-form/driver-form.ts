import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { finalize, firstValueFrom, Subscription, take, throwIfEmpty } from 'rxjs';

import { AuthStore } from '../../../core/auth/auth-store';
import {
  DRIVER_STATUSES,
  ENGAGEMENT_TYPES,
  SALARY_PERIODS,
} from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { PAY_METHOD_LABELS } from '../../../core/utils/driver';
import { FormMode, injectFormDialogData } from '../../../shared/forms/form-dialog-data';
import { FormFields, FormSection, options } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { calendarDate, compact, decimalString, isoDate } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import {
  DriverPerDiemPolicyForm,
  driverPolicyGroup,
  driverPolicyValue,
} from '../../per-diems/policy-forms';
import {
  CreateDriverInput,
  DriverDefaults,
  DriverPayMethod,
  DriverStatus,
} from '../drivers.models';
import { DriversService } from '../drivers.service';

@Component({
  providers: [FormWorkflow],
  selector: 'app-driver-form',
  imports: [CommonModule, FormFields, FormShell, DriverPerDiemPolicyForm],
  templateUrl: './driver-form.html',
})
export class DriverForm {
  readonly actions = inject(ActionsService);
  readonly dialogData = injectFormDialogData<ReturnType<DriverForm['form']['getRawValue']>>();
  readonly recordId = this.dialogData.recordId ?? '';
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly data = inject(DriversService);

  private readonly formBuilder = inject(FormBuilder);
  private readonly fb = this.formBuilder.nonNullable;

  // Mode & permissions

  readonly isEditMode = this.dialogData.mode === FormMode.Edit;

  private readonly editId = this.recordId;

  readonly canManage = computed(() =>
    ['OWNER', 'ADMIN', 'ACCOUNTANT'].includes(this.auth.user()?.role ?? ''),
  );

  // Driver loading

  readonly initializing = signal(false);
  readonly initializationError = signal('');
  private loadSubscription?: Subscription;

  // Company defaults

  readonly readDriverDefaults = computed<DriverDefaults>(() => {
    const company = this.auth.company();

    return {
      defaultReimbursementPercent: company?.defaultReimbursementPercent ?? '100',
      defaultDeductionPercent: company?.defaultDeductionPercent ?? '100',
      complianceWarningDays: company?.complianceWarningDays ?? 60,
    };
  });

  get defaults(): DriverDefaults {
    return this.readDriverDefaults();
  }

  // Typed reactive form

  readonly form = this.fb.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    phone: [''],
    email: ['', Validators.email],
    employeeNumber: [''],

    engagementType: this.fb.control<NonNullable<CreateDriverInput['engagementType']>>(
      'EMPLOYEE',
      Validators.required,
    ),
    status: this.fb.control<DriverStatus>('ACTIVE', Validators.required),

    hireDate: this.fb.control<Date | null>(null),

    cdlNumber: [''],
    cdlState: [''],
    cdlExpiration: this.fb.control<Date | null>(null),
    medicalCardExpiration: this.fb.control<Date | null>(null),

    defaultPayMethod: this.fb.control<DriverPayMethod>('PER_MILE', Validators.required),
    defaultPayRate: [0.65, [Validators.required, Validators.min(0)]],
    flatRateUnit: this.fb.control<'PER_LOAD' | 'PER_TRIP'>('PER_LOAD'),
    salaryPeriod: ['WEEKLY'],

    perDiemConfig: driverPolicyGroup(this.formBuilder),

    defaultReimbursementPercent: [
      Number(this.defaults.defaultReimbursementPercent),
      [Validators.min(0), Validators.max(100)],
    ],

    defaultDeductionPercent: [
      Number(this.defaults.defaultDeductionPercent),
      [Validators.min(0), Validators.max(100)],
    ],

    notes: [''],
  });

  // Form sections

  readonly sections: FormSection[] = [
    {
      label: 'Basic',
      fields: [
        {
          key: 'firstName',
          label: 'First name',
          required: true,
        },
        {
          key: 'lastName',
          label: 'Last name',
          required: true,
        },
        { key: 'phone', label: 'Phone' },
        {
          key: 'email',
          label: 'Email',
          type: FieldType.Email,
        },
        {
          key: 'employeeNumber',
          label: 'Employee ID',
        },
        {
          key: 'engagementType',
          label: 'Engagement type',
          type: FieldType.Select,
          required: true,
          options: options([...ENGAGEMENT_TYPES]),
        },
        {
          key: 'status',
          label: 'Status',
          type: FieldType.Select,
          required: true,
          options: options([...DRIVER_STATUSES]),
        },
        {
          key: 'hireDate',
          label: 'Hire date',
          type: FieldType.Date,
        },
        {
          key: 'notes',
          label: 'Notes',
          type: FieldType.Textarea,
        },
      ],
    },
    {
      label: 'License & Compliance',
      fields: [
        { key: 'cdlNumber', label: 'CDL number' },
        { key: 'cdlState', label: 'CDL state' },
        {
          key: 'cdlExpiration',
          label: 'CDL expiration',
          type: FieldType.Date,
        },
        {
          key: 'medicalCardExpiration',
          label: 'Medical card expiration',
          type: FieldType.Date,
        },
      ],
    },
    {
      label: 'Pay & Defaults',
      extraControls: ['perDiemConfig'],
      fields: [
        {
          key: 'defaultPayMethod',
          label: 'Pay method',
          required: true,
          type: FieldType.Select,
          options: Object.entries(PAY_METHOD_LABELS).map(([value, label]) => ({ value, label })),
        },
        {
          key: 'defaultPayRate',
          label: 'Rate per Mile ($/mi)',
          required: true,
          type: FieldType.Number,
          min: 0,
        },
        {
          key: 'defaultReimbursementPercent',
          label: 'Default reimbursement (%)',
          type: FieldType.Number,
          min: 0,
          max: 100,
        },
        {
          key: 'defaultDeductionPercent',
          label: 'Default deduction (%)',
          type: FieldType.Number,
          min: 0,
          max: 100,
        },
      ],
    },
  ];
  readonly wizard = inject(FormWorkflow);

  // Hydration

  constructor() {
    this.wizard.init(this.form, this.sections);
    this.form.controls.defaultPayMethod.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncPayFields());
    this.syncPayFields();
    if (this.dialogData.mode !== FormMode.Create) this.load();
    else if (this.dialogData.values) this.form.patchValue(this.dialogData.values);
    this.syncPayFields();
    effect(() => {
      if (this.isEditMode) return;

      const defaults = this.readDriverDefaults();

      const reimbursement = this.form.controls.defaultReimbursementPercent;

      const deduction = this.form.controls.defaultDeductionPercent;

      if (reimbursement.pristine) {
        reimbursement.setValue(Number(defaults.defaultReimbursementPercent), { emitEvent: false });
      }

      if (deduction.pristine) {
        deduction.setValue(Number(defaults.defaultDeductionPercent), { emitEvent: false });
      }
    });
  }

  private syncPayFields() {
    const method = this.form.controls.defaultPayMethod.value;
    const labels: Record<DriverPayMethod, string> = {
      PER_MILE: 'Rate per Mile ($/mi)',
      PERCENTAGE: 'Percentage of Load Revenue (%)',
      FLAT_RATE: 'Flat Rate ($)',
      HOURLY: 'Hourly Rate ($/hour)',
      SALARY: 'Salary Amount ($)',
      CUSTOM: 'Pay rate',
    };
    const rate = this.form.controls.defaultPayRate;
    rate.setValidators([
      Validators.required,
      Validators.min(0),
      ...(method === 'PERCENTAGE' ? [Validators.max(100)] : []),
    ]);
    rate.updateValueAndValidity({ emitEvent: false });
    for (const [control, active] of [
      [this.form.controls.flatRateUnit, method === 'FLAT_RATE'],
      [this.form.controls.salaryPeriod, method === 'SALARY'],
    ] as const) {
      control.setValidators(active ? [Validators.required] : []);
      if (active) control.enable({ emitEvent: false });
      else control.disable({ emitEvent: false });
      control.updateValueAndValidity({ emitEvent: false });
    }
    const fields = this.sections[2].fields.filter(
      (f) => !['flatRateUnit', 'salaryPeriod'].includes(f.key),
    );
    const index = fields.findIndex((f) => f.key === 'defaultPayRate');
    fields[index] = {
      ...fields[index],
      label: labels[method] ?? 'Pay rate',
      max: method === 'PERCENTAGE' ? 100 : undefined,
    };
    if (method === 'FLAT_RATE')
      fields.splice(index, 0, {
        key: 'flatRateUnit',
        label: 'Flat Rate Applies To',
        type: FieldType.Select,
        required: true,
        options: [
          { value: 'PER_LOAD', label: 'Per Load' },
          { value: 'PER_TRIP', label: 'Per Trip' },
        ],
      });
    if (method === 'SALARY')
      fields.splice(index, 0, {
        key: 'salaryPeriod',
        label: 'Salary Period',
        type: FieldType.Select,
        required: true,
        options: options([...SALARY_PERIODS]),
      });
    this.sections[2].fields = fields;
  }

  load(): void {
    if (!this.recordId) {
      this.initializationError.set('Choose a record to edit or duplicate.');
      return;
    }
    if (this.form.dirty) return;
    this.loadSubscription?.unsubscribe();
    this.initializing.set(true);
    this.initializationError.set('');
    this.loadSubscription = this.data
      .get(this.editId)
      .pipe(
        take(1),
        throwIfEmpty(() => new Error('The driver was not found.')),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.initializing.set(false)),
      )
      .subscribe({
        next: (driver) => {
          if (!driver) {
            this.initializationError.set('The driver was not found.');
            return;
          }
          if (this.form.dirty) {
            this.initializationError.set(
              'The record could not be applied because the form has unsaved changes. Reopen it to try again.',
            );
            return;
          }
          this.form.patchValue(
            {
              firstName: driver.firstName ?? '',
              lastName: driver.lastName ?? '',
              phone: driver.phone ?? '',
              email: driver.email ?? '',
              employeeNumber: driver.employeeNumber ?? '',

              engagementType: driver.engagementType ?? 'EMPLOYEE',
              status: driver.status ?? 'ACTIVE',

              hireDate: calendarDate(driver.hireDate),

              cdlNumber: driver.cdlNumber ?? '',
              cdlState: driver.cdlState ?? '',
              cdlExpiration: calendarDate(driver.cdlExpiration),
              medicalCardExpiration: calendarDate(driver.medicalCardExpiration),

              defaultPayMethod: driver.defaultPayMethod ?? 'PER_MILE',
              defaultPayRate: Number(driver.defaultPayRate ?? 0.65),
              salaryPeriod: driver.salaryPeriod ?? 'WEEKLY',
              flatRateUnit: driver.flatRateUnit ?? 'PER_LOAD',

              defaultReimbursementPercent: Number(
                driver.defaultReimbursementPercent ?? this.defaults.defaultReimbursementPercent,
              ),

              defaultDeductionPercent: Number(
                driver.defaultDeductionPercent ?? this.defaults.defaultDeductionPercent,
              ),

              notes: driver.notes ?? '',
            },
            { emitEvent: false },
          );

          this.form.setControl(
            'perDiemConfig',
            driverPolicyGroup(this.formBuilder, driver.perDiemConfig ?? undefined),
            { emitEvent: false },
          );

          this.syncPayFields();
          this.form.markAsPristine();
          this.form.markAsUntouched();
        },
        error: (error: unknown) => {
          this.initializationError.set(
            error instanceof Error ? error.message : 'Unable to load the driver.',
          );
        },
      });
  }

  save() {
    if (this.initializing() || this.initializationError()) return;
    return this.wizard.submit(async () => {
      const v = this.form.getRawValue();

      if (v.defaultPayMethod === 'PERCENTAGE' && v.defaultPayRate > 100) {
        throw new Error('Percentage pay must be from 0 to 100.');
      }

      const row: CreateDriverInput = compact({
        ...v,

        firstName: v.firstName.trim(),
        lastName: v.lastName.trim(),

        engagementType: v.engagementType,

        status: v.status,

        hireDate: isoDate(v.hireDate) ?? null,

        cdlExpiration: isoDate(v.cdlExpiration) ?? null,

        medicalCardExpiration: isoDate(v.medicalCardExpiration) ?? null,

        defaultPayMethod: v.defaultPayMethod,

        defaultPayRate: decimalString(v.defaultPayRate, 4),
        flatRateUnit: v.defaultPayMethod === 'FLAT_RATE' ? v.flatRateUnit : undefined,
        salaryPeriod: v.defaultPayMethod === 'SALARY' ? v.salaryPeriod : undefined,

        defaultReimbursementPercent: decimalString(v.defaultReimbursementPercent),

        defaultDeductionPercent: decimalString(v.defaultDeductionPercent),

        perDiemConfig: this.canManage() ? driverPolicyValue(v.perDiemConfig) : undefined,
      });

      if (this.isEditMode) {
        if (!this.editId) {
          throw new Error('Choose a driver to edit.');
        }

        await firstValueFrom(
          this.data.updateDriver(this.editId, row).pipe(takeUntilDestroyed(this.destroyRef)),
        );
      } else {
        await firstValueFrom(this.data.createDriver(row).pipe(takeUntilDestroyed(this.destroyRef)));
      }
    }, 'Driver saved.');
  }
}
