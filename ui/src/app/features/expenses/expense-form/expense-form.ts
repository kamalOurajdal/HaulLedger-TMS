import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { money } from '../../../domain/utils/money';
import { compact, decimalString, isoDate } from '../../../shared/forms/input-values';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import type { CreateFuelInput } from '../../fuel/fuel.models';
import { FuelService } from '../../fuel/fuel.service';
import { MaintenanceService } from '../../maintenance/maintenance.service';
import type { CreateExpenseInput } from '../expenses.models';
import { ExpensesService } from '../expenses.service';

import { FUEL_TYPES, PAID_BY } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { FormField, FormFields, FormSection, options } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: ExpensesService }],
  selector: 'app-expense-form',
  imports: [CommonModule, FormFields, FormShell],
  templateUrl: './expense-form.html',
})
export class ExpenseForm {
  private maintenanceService = inject(MaintenanceService);
  private fuelService = inject(FuelService);
  data = inject(RECORD_CONTEXT);
  private expensesService = inject(ExpensesService);
  a = inject(ActionsService);
  fb = inject(FormBuilder).nonNullable;
  form = this.fb.group({
    date: [new Date(), Validators.required],
    categoryId: [
      this.a.title() === 'Add Fuel'
        ? (this.data.expenseCategories().find((c) => c.systemKey === 'FUEL')?.id ?? '')
        : this.a.title().includes('Maintenance')
          ? (this.data.expenseCategories().find((c) => c.systemKey === 'MAINTENANCE')?.id ?? '')
          : '',
      Validators.required,
    ],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    vendorId: [''],
    description: [''],
    truckId: [''],
    trailerId: [''],
    tripId: [''],
    loadId: [''],
    driverId: [''],
    paidBy: ['COMPANY'],
    driverAdjustmentType: ['NONE'],
    driverAdjustmentPercent: [100, [Validators.min(0), Validators.max(100)]],
    gallons: [0],
    pricePerGallon: [0],
    city: [''],
    state: [''],
    fuelType: ['DIESEL'],
    odometer: [0, Validators.min(0)],
    maintenanceType: ['SERVICE'],
    serviceType: [''],
    nextDueDate: this.fb.control<Date | null>(null),
    nextDueMiles: [0, Validators.min(0)],
  });
  sections: FormSection[] = [
    { label: 'Expense', fields: [] },
    { label: 'Associations', fields: [] },
    { label: 'Payment & Driver', fields: [] },
    { label: 'Receipt', fields: [] },
  ];
  wizard = new FormWorkflow(this.form, this.sections, this.a);
  receipt = '';
  constructor() {
    const c = this.a.context,
      trip = this.data.trips().find((t) => t.id === c),
      load = this.data.loads().find((l) => l.id === c);
    if (trip)
      this.form.patchValue({
        tripId: trip.id,
        truckId: trip.truckId,
        trailerId: trip.trailerId || '',
        driverId: trip.driverId,
      });
    if (load) {
      const t = this.data.loadTrip(load.id);
      this.form.patchValue({
        loadId: load.id,
        tripId: t?.id || '',
        truckId: t?.truckId || '',
        driverId: t?.driverId || '',
      });
    }
    if (this.data.trucks().some((t) => t.id === c)) this.form.patchValue({ truckId: c });
    if (this.data.trailers().some((t) => t.id === c)) this.form.patchValue({ trailerId: c });
    if (this.data.vendors().some((t) => t.id === c)) this.form.patchValue({ vendorId: c });
    this.form.controls.tripId.valueChanges.subscribe((id) => {
      const t = this.data.trips().find((t) => t.id === id);
      if (t)
        this.form.patchValue(
          {
            truckId: t.truckId,
            trailerId: this.isMaintenance() ? '' : t.trailerId || '',
            driverId: t.driverId,
            loadId: '',
          },
          { emitEvent: false },
        );
      this.configure();
    });
    this.form.controls.loadId.valueChanges.subscribe((id) => {
      const t = this.data.loadTrip(id);
      if (t)
        this.form.patchValue(
          { tripId: t.id, truckId: t.truckId, driverId: t.driverId },
          { emitEvent: false },
        );
      this.configure();
    });
    for (const key of ['categoryId', 'maintenanceType', 'paidBy', 'driverAdjustmentType'] as const)
      this.form.controls[key].valueChanges.subscribe(() => this.configure());
    this.form.controls.driverId.valueChanges.subscribe((id) => {
      const d = this.data.getDriver(id);
      if (d)
        this.form.controls.driverAdjustmentPercent.setValue(
          this.form.controls.driverAdjustmentType.value === 'DEDUCT'
            ? Number(d.defaultDeductionPercent ?? 100)
            : Number(d.defaultReimbursementPercent ?? 100),
        );
    });
    for (const key of ['gallons', 'pricePerGallon'] as const)
      this.form.controls[key].valueChanges.subscribe(() => {
        const v = this.form.getRawValue();
        if (v.gallons > 0 && v.pricePerGallon > 0)
          this.form.controls.amount.setValue(money(v.gallons * v.pricePerGallon));
      });
    const hints = this.a.values;
    if (hints['amount']) {
      this.form.patchValue({
        amount: Number(hints['amount']),
        gallons: Number(hints['gallons'] || 0),
        city: String(hints['city'] || ''),
        state: String(hints['state'] || ''),
        vendorId: this.data.vendors().find((v) => v.name === hints['vendor'])?.id || '',
      });
      this.form.markAsDirty();
    }
    this.configure();
  }
  isFuel() {
    return this.data.categoryKey(this.form.controls.categoryId.value) === 'FUEL';
  }
  isMaintenance() {
    return this.data.categoryKey(this.form.controls.categoryId.value) === 'MAINTENANCE';
  }
  configure() {
    const v = this.form.getRawValue(),
      fuel = this.isFuel(),
      maintenance = this.isMaintenance(),
      service = maintenance && v.maintenanceType === 'SERVICE';
    const choose = (
      key: string,
      label: string,
      rows: { id: string; name: string }[],
      required = false,
    ): FormField => ({
      key,
      label,
      type: 'select',
      required,
      options: rows.map((r) => ({ value: r.id, label: r.name })),
    });
    const expense: FormField[] = [
      { key: 'date', label: 'Date', type: 'date', required: true },
      choose(
        'categoryId',
        'Category',
        this.data.expenseCategories().filter((c) => c.active),
        true,
      ),
      { key: 'amount', label: 'Total ($)', type: 'number', required: true, min: 0.01 },
      choose('vendorId', 'Vendor', this.data.vendors(), service),
      { key: 'description', label: 'Description', type: 'textarea' },
    ];
    const association: FormField[] = [
      choose(
        'truckId',
        'Truck',
        this.data.trucks().map((t) => ({ id: t.id, name: t.unitNumber })),
        fuel,
      ),
      choose(
        'trailerId',
        'Trailer',
        this.data.trailers().map((t) => ({ id: t.id, name: t.unitNumber })),
      ),
      choose(
        'tripId',
        'Trip',
        this.data.trips().map((t) => ({ id: t.id, name: t.tripNumber })),
      ),
      choose(
        'loadId',
        'Load',
        (v.tripId ? this.data.tripLoads(v.tripId) : this.data.loads()).map((l) => ({
          id: l.id,
          name: l.loadNumber,
        })),
      ),
      choose(
        'driverId',
        'Driver',
        this.data.drivers().map((d) => ({ id: d.id, name: d.firstName + ' ' + d.lastName })),
      ),
    ];
    if (fuel) {
      expense.push(
        { key: 'gallons', label: 'Gallons', type: 'number', required: true, min: 0.01 },
        { key: 'pricePerGallon', label: 'Price / gallon ($)', type: 'number', min: 0 },
      );
      association.push(
        { key: 'city', label: 'Purchase city', required: true },
        { key: 'state', label: 'Purchase state', required: true },
        {
          key: 'fuelType',
          label: 'Fuel type',
          type: 'select',
          options: options([...FUEL_TYPES]),
        },
        { key: 'odometer', label: 'Odometer', type: 'number', min: 0 },
      );
    }
    if (maintenance) {
      expense.push({
        key: 'maintenanceType',
        label: 'Maintenance type',
        type: 'select',
        options: [
          { value: 'SERVICE', label: 'Service / Repair' },
          { value: 'PARTS', label: 'Parts / Supplies Only' },
        ],
      });
      if (service)
        association.push(
          { key: 'serviceType', label: 'Service type', required: true },
          { key: 'odometer', label: 'Service odometer', type: 'number', min: 0 },
          { key: 'nextDueMiles', label: 'Next due mileage', type: 'number', min: 0 },
          { key: 'nextDueDate', label: 'Next due date', type: 'date' },
        );
    }
    if (this.data.categoryKey(v.categoryId) === 'SOFTWARE') {
      association.length = 0;
      this.form.patchValue(
        { truckId: '', trailerId: '', tripId: '', loadId: '', driverId: '' },
        { emitEvent: false },
      );
    }
    const payment: FormField[] = [
      {
        key: 'paidBy',
        label: 'Who paid?',
        type: 'select',
        options: options([...PAID_BY]),
      },
      {
        key: 'driverAdjustmentType',
        label: 'Driver adjustment',
        type: 'select',
        options: options(
          v.paidBy === 'DRIVER' ? ['NONE', 'REIMBURSE', 'DEDUCT'] : ['NONE', 'DEDUCT'],
        ),
      },
    ];
    if (v.paidBy === 'DRIVER' || v.driverAdjustmentType !== 'NONE')
      payment.push(
        choose(
          'driverId',
          v.paidBy === 'DRIVER' ? 'Driver who paid' : 'Driver to deduct from',
          this.data.drivers().map((d) => ({ id: d.id, name: d.firstName + ' ' + d.lastName })),
          true,
        ),
      );
    if (v.driverAdjustmentType !== 'NONE')
      payment.push({
        key: 'driverAdjustmentPercent',
        label: 'Adjustment (%)',
        type: 'number',
        min: 0,
        max: 100,
      });
    this.sections[0].label = fuel ? 'Fuel Purchase' : 'Expense';
    this.sections[0].fields = expense;
    this.sections[1].fields = association;
    this.sections[2].fields = payment;
    for (const key of [
      'truckId',
      'gallons',
      'city',
      'state',
      'serviceType',
      'vendorId',
      'driverId',
    ] as const) {
      const required = [...expense, ...association, ...payment].find(
        (f) => f.key === key,
      )?.required;
      this.form.controls[key].setValidators(
        required ? [Validators.required, ...(key === 'gallons' ? [Validators.min(0.01)] : [])] : [],
      );
      this.form.controls[key].updateValueAndValidity({ emitEvent: false });
    }
  }
  adjustmentAmount() {
    const v = this.form.getRawValue();
    return v.driverAdjustmentType === 'NONE'
      ? 0
      : money((v.amount * v.driverAdjustmentPercent) / 100);
  }
  fileChanged(event: Event) {
    this.receipt = (event.target as HTMLInputElement).files?.[0]?.name || '';
    this.form.markAsDirty();
  }
  save() {
    return this.wizard.submit(async () => {
      if (this.receipt)
        throw Error('File uploads are unavailable. Save the expense without an attachment.');
      const v = this.form.getRawValue(),
        fuel = this.isFuel(),
        service = this.isMaintenance() && v.maintenanceType === 'SERVICE';
      if (service && !!v.truckId === !!v.trailerId)
        throw Error('Select exactly one truck or trailer for this service.');
      const shared = compact({
        vendorId: v.vendorId || undefined,
        truckId: v.truckId || undefined,
        tripId: v.tripId || undefined,
        loadId: v.loadId || undefined,
        driverId: v.driverId || undefined,
        paidBy: v.paidBy as CreateExpenseInput['paidBy'],
        driverAdjustmentType: v.driverAdjustmentType as CreateExpenseInput['driverAdjustmentType'],
        driverAdjustmentPercent: decimalString(v.driverAdjustmentPercent),
      });
      if (fuel)
        await this.fuelService.create({
          ...shared,
          truckId: v.truckId,
          date: isoDate(v.date)!,
          city: v.city,
          state: v.state.toUpperCase(),
          gallons: decimalString(v.gallons, 3)!,
          pricePerGallon: decimalString(v.amount / v.gallons, 4)!,
          totalAmount: decimalString(v.amount),
          fuelType: v.fuelType as CreateFuelInput['fuelType'],
          odometer: decimalString(v.odometer),
        });
      else if (this.isMaintenance())
        await this.maintenanceService.create({
          ...shared,
          trailerId: v.trailerId || undefined,
          serviceType: v.serviceType || 'Parts / supplies',
          partsOnly: v.maintenanceType === 'PARTS',
          description: v.description,
          serviceDate: isoDate(v.date)!,
          cost: decimalString(v.amount)!,
          odometer: decimalString(v.odometer),
          nextDueMiles: v.nextDueMiles ? decimalString(v.nextDueMiles) : undefined,
          nextDueDate: isoDate(v.nextDueDate),
        });
      else
        await this.expensesService.create({
          ...shared,
          trailerId: v.trailerId || undefined,
          categoryId: v.categoryId,
          amount: decimalString(v.amount)!,
          date: isoDate(v.date)!,
          description: v.description,
        });
    }, 'Expense saved.');
  }
}
