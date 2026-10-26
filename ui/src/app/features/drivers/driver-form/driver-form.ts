import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { compact, decimalString, iso } from '../../../shared/forms/input-values';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { PerDiemsService } from '../../per-diems/per-diems.service';
import {
  DriverPerDiemPolicyForm,
  driverPolicyGroup,
  driverPolicyValue,
} from '../../per-diems/policy-forms';
import { DriversService } from '../drivers.service';

import {
  DRIVER_STATUSES,
  ENGAGEMENT_TYPES,
  SALARY_PERIODS,
} from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { PAY_METHOD_LABELS } from '../../../core/utils/driver';
import { FormFields, FormSection, options } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { CreateDriverInput, DriverPayMethod, DriverStatus } from '../drivers.models';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: DriversService }],
  selector: 'app-driver-form',
  imports: [CommonModule, FormFields, FormShell, DriverPerDiemPolicyForm],
  templateUrl: './driver-form.html',
})
export class DriverForm {
  policyStore = inject(PerDiemsService);
  data = inject(DriversService);
  actions = inject(ActionsService);
  fb = inject(FormBuilder).nonNullable;
  existing = this.data.getDriver(this.actions.context);
  d = this.existing;
  defaults = this.data.driverDefaults();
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
        perDiemConfig: this.policyStore.canManage()
          ? driverPolicyValue(v.perDiemConfig)
          : undefined,
      });
      this.d ? await this.data.updateDriver(this.d.id, row) : await this.data.createDriver(row);
    }, 'Driver saved.');
  }
}
