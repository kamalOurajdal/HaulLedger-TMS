import { CommonModule } from '@angular/common';
import { DriverPerDiemPolicyForm, driverPolicyGroup, driverPolicyValue } from '../per-diems/policy-forms';
import { PerDiemStore } from '../per-diems/per-diem.store';
import { Component, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
import { FormFields, FormSection, options } from '../../shared/forms/form-fields';
import { DRIVER_STATUSES, ENGAGEMENT_TYPES, SALARY_PERIODS } from '../../core/config/domain-options';
import { FormWorkflow } from '../../shared/forms/form-workflow';
import { FormShell } from '../../shared/forms/form-shell';
import {
  Driver,
  DriverPayMethod,
  DriverStatus,
  SalaryPeriod,
  DriverEndorsement,
  COMPANY_ID,
} from '../../domain/models/models';
import { PAY_METHOD_LABELS } from '../../core/utils/driver';
@Component({
  selector: 'app-driver-form',
  imports: [CommonModule, FormFields, FormShell, DriverPerDiemPolicyForm],
  templateUrl: './driver-form.html',
})
export class DriverForm {
  policyStore = inject(PerDiemStore);
  data = inject(WorkspaceService);
  actions = inject(ActionsService);
  fb = inject(FormBuilder).nonNullable;
  existing = this.data.getDriver(this.actions.context);
  d = this.existing;
  defaults = this.data.driverDefaults();
  form = this.fb.group({
    firstName: [this.d?.firstName || this.d?.fullName.split(' ')[0] || '', Validators.required],
    lastName: [
      this.d?.lastName || this.d?.fullName.split(' ').slice(1).join(' ') || '',
      Validators.required,
    ],
    phone: [this.d?.phone || ''],
    email: [this.d?.email || '', Validators.email],
    employeeNumber: [this.d?.employeeNumber || ''],
    engagementType: [this.d?.engagementType || 'COMPANY_DRIVER', Validators.required],
    status: [this.d?.status || 'ACTIVE', Validators.required],
    hireDate: [this.dateValue(this.d?.hireDate)],
    licenseNumber: [this.d?.license?.licenseNumber || ''],
    licenseState: [this.d?.license?.state || ''],
    licenseClass: [this.d?.license?.class || 'A'],
    licenseExpiration: [this.dateValue(this.d?.license?.expirationDate)],
    endorsements: [this.d?.license?.endorsements?.join(', ') || ''],
    medicalCardExpiration: [this.dateValue(this.d?.license?.medicalCardExpiration)],
    payMethod: [this.d?.payConfig?.method || 'PER_MILE'],
    payRate: [this.d?.payConfig?.rate || 0.65, Validators.min(0)],
    salaryPeriod: [this.d?.payConfig?.salaryPeriod || 'WEEKLY'],
    perDiemConfig: driverPolicyGroup(inject(FormBuilder), this.d?.perDiemConfig),
    reimbursementPercent: [
      this.d?.expensePolicy?.defaultReimbursementPercent ??
        this.defaults.defaultReimbursementPercent,
      [Validators.min(0), Validators.max(100)],
    ],
    deductionPercent: [
      this.d?.expensePolicy?.defaultDeductionPercent ?? this.defaults.defaultDeductionPercent,
      [Validators.min(0), Validators.max(100)],
    ],
    homeCity: [this.d?.homeLocation?.city || ''],
    homeState: [this.d?.homeLocation?.state || ''],
    emergencyName: [this.d?.emergencyContact?.name || ''],
    emergencyPhone: [this.d?.emergencyContact?.phone || ''],
    emergencyRelationship: [this.d?.emergencyContact?.relationship || ''],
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
      ],
    },
    {
      label: 'License & Compliance',
      fields: [
        { key: 'licenseNumber', label: 'CDL number' },
        { key: 'licenseState', label: 'CDL state' },
        { key: 'licenseClass', label: 'Class' },
        { key: 'licenseExpiration', label: 'CDL expiration', type: 'date' },
        {
          key: 'endorsements',
          label: 'Endorsements',
          hint: 'Comma-separated: HAZMAT, TANKER, DOUBLE_TRIPLE, PASSENGER, SCHOOL_BUS, OTHER',
        },
        { key: 'medicalCardExpiration', label: 'Medical card expiration', type: 'date' },
      ],
    },
    {
      label: 'Pay & Defaults',
      controls: ['payMethod', 'payRate', 'salaryPeriod', 'perDiemConfig', 'reimbursementPercent', 'deductionPercent'],
      fields: [
        {
          key: 'payMethod',
          label: 'Pay method',
          type: 'select',
          options: Object.entries(PAY_METHOD_LABELS).map(([value, label]) => ({ value, label })),
        },
        { key: 'payRate', label: 'Pay rate', type: 'number', min: 0 },
        {
          key: 'salaryPeriod',
          label: 'Salary period',
          type: 'select',
          options: options([...SALARY_PERIODS]),
        },
        {
          key: 'reimbursementPercent',
          label: 'Default reimbursement (%)',
          type: 'number',
          min: 0,
          max: 100,
        },
        {
          key: 'deductionPercent',
          label: 'Default deduction (%)',
          type: 'number',
          min: 0,
          max: 100,
        },
      ],
    },
    {
      label: 'Additional',
      fields: [
        { key: 'homeCity', label: 'Home city' },
        { key: 'homeState', label: 'Home state' },
        { key: 'emergencyName', label: 'Emergency contact' },
        { key: 'emergencyPhone', label: 'Emergency phone' },
        { key: 'emergencyRelationship', label: 'Relationship' },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
  ];
  wizard = new FormWorkflow(this.form, this.sections, this.actions);
  private dateValue(value?: string): Date | null {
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
      if (v.payMethod === 'PERCENTAGE_OF_LOAD' && v.payRate > 100)
        throw Error('Percentage pay must be from 0 to 100.');
      const allowed = ['HAZMAT', 'TANKER', 'DOUBLE_TRIPLE', 'PASSENGER', 'SCHOOL_BUS', 'OTHER'];
      const endorsements = v.endorsements
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      if (endorsements.some((e) => !allowed.includes(e)))
        throw Error('Choose one of the listed endorsements.');
      const row: Driver = {
        id: this.d?.id || this.data.id('driver'),
        companyId: this.data.company().id,
        firstName: v.firstName.trim(),
        lastName: v.lastName.trim(),
        fullName: `${v.firstName.trim()} ${v.lastName.trim()}`,
        initials: '',
        phone: v.phone,
        email: v.email,
        employeeNumber: v.employeeNumber,
        engagementType: v.engagementType as Driver['engagementType'],
        status: v.status as DriverStatus,
        hireDate: this.dateString(v.hireDate),
        license: {
          licenseNumber: v.licenseNumber,
          state: v.licenseState,
          class: v.licenseClass,
          expirationDate: this.dateString(v.licenseExpiration),
          endorsements: endorsements as DriverEndorsement[],
          medicalCardExpiration: this.dateString(v.medicalCardExpiration),
        },
        payConfig: {
          method: v.payMethod as DriverPayMethod,
          rate: v.payRate,
          salaryPeriod: v.salaryPeriod as SalaryPeriod,
          currency: 'USD',
        },
        perDiemConfig: this.policyStore.canManage() ? driverPolicyValue(v.perDiemConfig) : undefined,
        expensePolicy: {
          defaultReimbursementPercent: v.reimbursementPercent,
          defaultDeductionPercent: v.deductionPercent,
        },
        homeLocation: { city: v.homeCity, state: v.homeState },
        emergencyContact: {
          name: v.emergencyName,
          phone: v.emergencyPhone,
          relationship: v.emergencyRelationship,
        },
        notes: v.notes,
        createdAt: this.d?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      this.d ? await this.data.updateDriver(row) : await this.data.createDriver(row);
    }, 'Driver saved.');
  }
}
