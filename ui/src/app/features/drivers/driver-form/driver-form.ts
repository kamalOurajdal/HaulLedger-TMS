
import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { switchMap } from 'rxjs';

import { AuthStore } from '../../../core/auth/auth-store';
import {
  DRIVER_STATUSES,
  ENGAGEMENT_TYPES,
  SALARY_PERIODS,
} from '../../../core/config/domain-options';
import { PAY_METHOD_LABELS } from '../../../core/utils/driver';

import {
  ErrorState,
  LoadingSkeleton,
} from '../../../shared/components/presentation-state';
import { ActionForm } from '../../../shared/forms/action-form';
import {
  FormFields,
  FormSection,
  options,
} from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import {
  compact,
  decimalString,
  iso,
} from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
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
    CommonModule,
    LoadingSkeleton,
    ErrorState,
    FormFields,
    FormShell,
    DriverPerDiemPolicyForm,
  ],
  templateUrl: './driver-form.html',
})
export class DriverForm extends ActionForm {
  readonly auth = inject(AuthStore);
  readonly data = inject(DriversService);
  readonly policyStore = inject(PerDiemsService);

  private readonly formBuilder = inject(FormBuilder);
  private readonly fb = this.formBuilder.nonNullable;

  // --------------------------------------------------
  // Mode & permissions
  // --------------------------------------------------

  readonly isEditMode = this.actions.title().startsWith('Edit ');

  private readonly editId = this.isEditMode
    ? this.actions.context
    : null;

  readonly canManage = computed(() =>
    ['OWNER', 'ADMIN', 'ACCOUNTANT'].includes(
      this.auth.user()?.role ?? '',
    ),
  );

  // --------------------------------------------------
  // Driver loading
  // --------------------------------------------------

  private readonly refreshTick = signal(0);

  readonly editRecord =
    this.isEditMode && this.editId
      ? toSignal(
          toObservable(this.refreshTick).pipe(
            switchMap(() =>
              requestState(this.data.get(this.editId!)),
            ),
          ),
        )
      : undefined;

  readonly initializing = computed(
    () =>
      this.isEditMode &&
      !!this.editId &&
      (this.editRecord?.()?.loading ?? true),
  );

  readonly initializationError = computed(() => {
    if (this.isEditMode && !this.editId) {
      return 'Choose a driver to edit.';
    }

    return this.editRecord?.()?.error ?? '';
  });

  readonly readDrivers = computed<Driver[]>(() => {
    const driver = this.editRecord?.()?.value;
    return driver ? [driver as Driver] : [];
  });

  get d(): Driver | undefined {
    return this.readDrivers()[0];
  }

  get existing(): Driver | undefined {
    return this.d;
  }

  readGetDriver(id: string): Driver | undefined {
    return this.readDrivers().find(
      (driver) => driver.id === id,
    );
  }

  // Tracks the record already applied to the form.
  private hydratedRecordId: string | null = null;

  refresh(): void {
    if (!this.editId || this.form.dirty) return;

    this.hydratedRecordId = null;
    this.refreshTick.update((n) => n + 1);
  }

  private readonly savedSubscription = this.actions.saved
    .pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());

  // --------------------------------------------------
  // Company defaults
  // --------------------------------------------------

  readonly readDriverDefaults = computed<DriverDefaults>(() => {
    const company = this.auth.company();

    return {
      defaultReimbursementPercent:
        company?.defaultReimbursementPercent ?? '100',
      defaultDeductionPercent:
        company?.defaultDeductionPercent ?? '100',
      complianceWarningDays:
        company?.complianceWarningDays ?? 60,
    };
  });

  get defaults(): DriverDefaults {
    return this.readDriverDefaults();
  }

  // --------------------------------------------------
  // Typed reactive form
  // --------------------------------------------------

  readonly form = this.fb.group({
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    phone: [''],
    email: ['', Validators.email],
    employeeNumber: [''],

    engagementType: ['EMPLOYEE', Validators.required],
    status: ['ACTIVE', Validators.required],

    hireDate: this.fb.control<Date | null>(null),

    cdlNumber: [''],
    cdlState: [''],
    cdlExpiration: this.fb.control<Date | null>(null),
    medicalCardExpiration:
      this.fb.control<Date | null>(null),

    defaultPayMethod: ['PER_MILE'],
    defaultPayRate: [0.65, Validators.min(0)],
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

  // --------------------------------------------------
  // Form sections
  // --------------------------------------------------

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
      controls: ['perDiemConfig'],
      fields: [
        {
          key: 'defaultPayMethod',
          label: 'Pay method',
          type: FieldType.Select,
          options: Object.entries(PAY_METHOD_LABELS).map(
            ([value, label]) => ({ value, label }),
          ),
        },
        {
          key: 'defaultPayRate',
          label: 'Pay rate',
          type: FieldType.Number,
          min: 0,
        },
        {
          key: 'salaryPeriod',
          label: 'Salary period',
          type: FieldType.Select,
          options: options([...SALARY_PERIODS]),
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

  // --------------------------------------------------
  // Hydration
  // --------------------------------------------------

  private readonly hydrate = effect(() => {
    const driver = this.d;

    if (!driver) return;
    if (driver.id !== this.editId) return;
    if (this.hydratedRecordId === driver.id) return;

    // Do not overwrite unsaved user input.
    if (this.form.dirty) return;

    this.form.patchValue(
      {
        firstName: driver.firstName ?? '',
        lastName: driver.lastName ?? '',
        phone: driver.phone ?? '',
        email: driver.email ?? '',
        employeeNumber: driver.employeeNumber ?? '',

        engagementType:
          driver.engagementType ?? 'EMPLOYEE',
        status: driver.status ?? 'ACTIVE',

        hireDate: this.dateValue(driver.hireDate),

        cdlNumber: driver.cdlNumber ?? '',
        cdlState: driver.cdlState ?? '',
        cdlExpiration:
          this.dateValue(driver.cdlExpiration),
        medicalCardExpiration:
          this.dateValue(driver.medicalCardExpiration),

        defaultPayMethod:
          driver.defaultPayMethod ?? 'PER_MILE',
        defaultPayRate:
          Number(driver.defaultPayRate ?? 0.65),
        salaryPeriod: driver.salaryPeriod ?? 'WEEKLY',

        defaultReimbursementPercent: Number(
          driver.defaultReimbursementPercent ??
            this.defaults.defaultReimbursementPercent,
        ),

        defaultDeductionPercent: Number(
          driver.defaultDeductionPercent ??
            this.defaults.defaultDeductionPercent,
        ),

        notes: driver.notes ?? '',
      },
      { emitEvent: false },
    );

    this.form.setControl(
      'perDiemConfig',
      driverPolicyGroup(
        this.formBuilder,
        driver.perDiemConfig ?? undefined,
      ),
      { emitEvent: false },
    );

    this.form.markAsPristine();
    this.form.markAsUntouched();

    this.hydratedRecordId = driver.id;
  });

  // Apply late-loading company defaults to new forms only.
  private readonly syncCompanyDefaults = effect(() => {
    if (this.isEditMode) return;

    const defaults = this.readDriverDefaults();

    const reimbursement =
      this.form.controls.defaultReimbursementPercent;

    const deduction =
      this.form.controls.defaultDeductionPercent;

    if (reimbursement.pristine) {
      reimbursement.setValue(
        Number(defaults.defaultReimbursementPercent),
        { emitEvent: false },
      );
    }

    if (deduction.pristine) {
      deduction.setValue(
        Number(defaults.defaultDeductionPercent),
        { emitEvent: false },
      );
    }
  });

  // --------------------------------------------------
  // Date helpers
  // --------------------------------------------------

  private dateValue(value?: string | null): Date | null {
    if (!value) return null;

    const [year, month, day] = value
      .slice(0, 10)
      .split('-')
      .map(Number);

    if (!year || !month || !day) return null;

    const date = new Date(year, month - 1, day);

    return date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day
      ? date
      : null;
  }

  private dateString(value: Date | null): string {
    if (!value) return '';

    return [
      value.getFullYear(),
      String(value.getMonth() + 1).padStart(2, '0'),
      String(value.getDate()).padStart(2, '0'),
    ].join('-');
  }

  // --------------------------------------------------
  // Save workflow
  // --------------------------------------------------

  protected override get successMessage(): string {
    return 'Driver saved.';
  }

  protected override canSave(): boolean {
    if (!this.isEditMode) return true;

    return (
      !!this.editId &&
      !this.initializing() &&
      !this.initializationError() &&
      this.hydratedRecordId === this.editId
    );
  }

  protected override async saveRecord(): Promise<void> {
    const v = this.form.getRawValue();

    if (
      v.defaultPayMethod === 'PERCENTAGE' &&
      v.defaultPayRate > 100
    ) {
      throw new Error(
        'Percentage pay must be from 0 to 100.',
      );
    }

    const row: CreateDriverInput = compact({
      ...v,

      firstName: v.firstName.trim(),
      lastName: v.lastName.trim(),

      engagementType:
        v.engagementType as CreateDriverInput['engagementType'],

      status: v.status as DriverStatus,

      hireDate:
        iso(this.dateString(v.hireDate)) ?? null,

      cdlExpiration:
        iso(this.dateString(v.cdlExpiration)) ?? null,

      medicalCardExpiration:
        iso(this.dateString(v.medicalCardExpiration)) ?? null,

      defaultPayMethod:
        v.defaultPayMethod as DriverPayMethod,

      defaultPayRate:
        decimalString(v.defaultPayRate, 4),

      defaultReimbursementPercent:
        decimalString(v.defaultReimbursementPercent),

      defaultDeductionPercent:
        decimalString(v.defaultDeductionPercent),

      perDiemConfig: this.canManage()
        ? driverPolicyValue(v.perDiemConfig)
        : undefined,
    });

    if (this.isEditMode) {
      if (!this.editId) {
        throw new Error('Choose a driver to edit.');
      }

      await this.execute(
        this.data.updateDriver(this.editId, row),
      );
    } else {
      await this.execute(
        this.data.createDriver(row),
      );
    }
  }
}
