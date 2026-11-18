import { Component, inject, input } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { map } from 'rxjs';
import { FormField, FormFields, options } from '../../../shared/forms/form-fields';
import { recordOption, recordOptionsPage } from '../../../shared/forms/form-schema';
import { calendarDate, compact, decimalString, isoDate } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { recordLabel } from '../../../shared/utils/record-label';
import { DriversService } from '../../drivers/drivers.service';
import { ExpenseCategoriesService } from '../../expense-categories/expense-categories.service';
import { MaintenanceExpenseInput } from '../../maintenance/maintenance.models';
import { LoadsService } from '../../loads/loads.service';
import { TripsService } from '../../trips/trips.service';
import { VendorsService } from '../../vendors/vendors.service';
import { Expense } from '../expenses.models';

export function expenseChargeForm(expense?: Expense, date = new Date()) {
  const fb = new FormBuilder().nonNullable;
  const adjustment = expense?.driverExpenseAdjustment_expense?.find((row) => row.type !== 'NONE');
  return fb.group({
    id: [expense?.id ?? ''],
    categoryId: [expense?.categoryId ?? '', Validators.required],
    date: [calendarDate(expense?.date) ?? date, Validators.required],
    amount: [expense ? Number(expense.amount) : 0, [Validators.required, Validators.min(0.01)]],
    description: [expense?.description ?? ''],
    vendorId: [expense?.vendorId ?? ''],
    tripId: [expense?.tripId ?? ''],
    loadId: [expense?.loadId ?? ''],
    driverId: [expense?.driverId ?? ''],
    paidBy: [expense?.paidBy ?? 'COMPANY'],
    driverAdjustmentType: [adjustment?.type ?? 'NONE'],
    driverAdjustmentPercent: [
      Number(adjustment?.percentage ?? 100),
      [Validators.min(0), Validators.max(100)],
    ],
  });
}
export function expenseChargeInput(form: FormGroup): MaintenanceExpenseInput {
  const v = form.getRawValue();
  if ((v.paidBy === 'DRIVER' || v.driverAdjustmentType !== 'NONE') && !v.driverId)
    throw new Error('Select a driver for expenses paid by a driver or with a driver adjustment.');
  if (v.loadId && v.tripId)
    throw new Error('Choose either a Trip or a Load for this expense, then clear the other.');
  return compact({
    categoryId: v.categoryId,
    date: isoDate(v.date)!,
    amount: decimalString(v.amount)!,
    description: v.description,
    vendorId: v.vendorId || undefined,
    tripId: v.tripId || null,
    loadId: v.loadId || null,
    driverId: v.driverId || undefined,
    paidBy: v.paidBy,
    driverAdjustmentType: v.driverAdjustmentType,
    driverAdjustmentPercent: decimalString(v.driverAdjustmentPercent),
  });
}

/** Charge fields shared by maintenance create/edit; uses the standard expense selectors. */
@Component({
  selector: 'app-expense-charge-editor',
  imports: [FormFields],
  template: `<app-form-fields [form]="form()" [fields]="fields()" />`,
})
export class ExpenseChargeEditor {
  form = input.required<FormGroup>();
  record = input<Expense>();
  private categories = inject(ExpenseCategoriesService);
  private vendors = inject(VendorsService);
  private drivers = inject(DriversService);
  private trips = inject(TripsService);
  private loads = inject(LoadsService);
  private readonly categoryOptions = (search: string, page: number, pageSize: number) =>
    this.categories
      .list({ search, scope: 'available', page, pageSize })
      .pipe(map(recordOptionsPage));
  private readonly vendorOptions = (search: string, page: number, pageSize: number) =>
    this.vendors.list({ search, scope: 'available', page, pageSize }).pipe(map(recordOptionsPage));
  private readonly driverOptions = (search: string, page: number, pageSize: number) =>
    this.drivers.list({ search, page, pageSize }).pipe(map(recordOptionsPage));
  private readonly tripOptions = (search: string, page: number, pageSize: number) =>
    this.trips.list({ search, page, pageSize }).pipe(map(recordOptionsPage));
  fields(): FormField[] {
    const row = this.record();
    const selected = (id?: string | null, label?: string) =>
      id && label ? [{ value: id, label }] : [];
    return [
      { key: 'description', label: 'Description', type: FieldType.Textarea },
      {
        key: 'categoryId',
        label: 'Category',
        type: FieldType.Select,
        required: true,
        loadOption: (value) => this.categories.get(value).pipe(map(recordOption)),
        loadOptions: this.categoryOptions,
        options: selected(row?.categoryId, row?.category?.name),
      },
      { key: 'date', label: 'Expense date', type: FieldType.Date, required: true },
      { key: 'amount', label: 'Amount ($)', type: FieldType.Number, min: 0.01, required: true },
      {
        key: 'vendorId',
        label: 'Vendor',
        type: FieldType.Select,
        loadOption: (value) => this.vendors.get(value).pipe(map(recordOption)),
        loadOptions: this.vendorOptions,
        options: selected(row?.vendorId, row?.vendor?.name),
      },
      {
        key: 'loadId',
        label: 'Load',
        type: FieldType.Select,
        hint: 'Link to a Load or a Trip. Clear the other field before saving.',
        loadOption: (id) => this.loads.get(id).pipe(map(recordOption)),
        loadOptions: (search, page, pageSize) =>
          this.loads.list({ search, page, pageSize }).pipe(map(recordOptionsPage)),
        options: selected(row?.loadId, row?.load?.loadNumber),
      },
      {
        key: 'tripId',
        label: 'Trip',
        type: FieldType.Select,
        loadOption: (value) => this.trips.get(value).pipe(map(recordOption)),
        loadOptions: this.tripOptions,
        options: selected(row?.tripId, row?.trip?.tripNumber),
      },
      {
        key: 'paidBy',
        label: 'Who paid?',
        type: FieldType.Select,
        options: options(['COMPANY', 'DRIVER', 'OTHER']),
      },
      {
        key: 'driverId',
        label: 'Driver',
        type: FieldType.Select,
        loadOption: (value) => this.drivers.get(value).pipe(map(recordOption)),
        loadOptions: this.driverOptions,
        options: selected(row?.driverId, row?.driver ? recordLabel(row.driver) : undefined),
      },
      {
        key: 'driverAdjustmentType',
        label: 'Driver adjustment',
        type: FieldType.Select,
        options: options(
          this.form().get('paidBy')?.value === 'DRIVER'
            ? ['NONE', 'REIMBURSE', 'DEDUCT']
            : ['NONE', 'DEDUCT'],
        ),
      },
      {
        key: 'driverAdjustmentPercent',
        label: 'Adjustment (%)',
        type: FieldType.Number,
        min: 0,
        max: 100,
      },
    ];
  }
}
