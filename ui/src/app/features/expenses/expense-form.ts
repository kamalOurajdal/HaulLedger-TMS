import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, Validators } from '@angular/forms';
import { WorkspaceService, money } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
import { Expense } from '../../domain/models/models';
import { FormFields, FormField, FormSection, options } from '../../shared/forms/form-fields';
import { FUEL_TYPES, PAID_BY } from '../../core/config/domain-options';
import { FormWorkflow } from '../../shared/forms/form-workflow';
import { FormShell } from '../../shared/forms/form-shell';
@Component({
  selector: 'app-expense-form',
  imports: [CommonModule, FormFields, FormShell],
  templateUrl: './expense-form.html',
})
export class ExpenseForm {
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  fb = inject(FormBuilder).nonNullable;
  form = this.fb.group({
    date: [new Date().toISOString().slice(0, 10), Validators.required],
    categoryId: [
      this.a.title() === 'Add Fuel'
        ? (this.data.expenseCategories().find((c) => c.systemKey === 'FUEL')?.id ?? '')
        : this.a.title().includes('Maintenance')
          ? (this.data.expenseCategories().find((c) => c.systemKey === 'MAINTENANCE')?.id ?? '')
          : '',
      Validators.required,
    ],
    subcategoryId: [''],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    vendorId: [''],
    description: [''],
    truckId: [''],
    trailerId: [''],
    tripId: [''],
    loadId: [''],
    driverId: [''],
    paidByType: ['COMPANY'],
    paidByDriverId: [''],
    adjustment: ['NONE'],
    percent: [100, [Validators.min(0), Validators.max(100)]],
    gallons: [0],
    price: [0],
    city: [''],
    state: [''],
    fuelType: ['Diesel'],
    odometer: [0, Validators.min(0)],
    maintenanceType: ['SERVICE'],
    serviceType: [''],
    nextDueDate: [''],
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
    for (const key of ['categoryId', 'maintenanceType', 'paidByType', 'adjustment'] as const)
      this.form.controls[key].valueChanges.subscribe(() => this.configure());
    this.form.controls.paidByDriverId.valueChanges.subscribe((id) => {
      const d = this.data.getDriver(id);
      if (d)
        this.form.controls.percent.setValue(
          this.form.controls.adjustment.value === 'DEDUCT'
            ? (d.expensePolicy?.defaultDeductionPercent ?? 100)
            : (d.expensePolicy?.defaultReimbursementPercent ?? 100),
        );
    });
    for (const key of ['gallons', 'price'] as const)
      this.form.controls[key].valueChanges.subscribe(() => {
        const v = this.form.getRawValue();
        if (v.gallons > 0 && v.price > 0)
          this.form.controls.amount.setValue(money(v.gallons * v.price));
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
        this.data.expenseCategories().filter((c) => c.isActive && !c.parentId),
        true,
      ),
      choose(
        'subcategoryId',
        'Subcategory',
        this.data.expenseCategories().filter((c) => c.parentId === v.categoryId && c.isActive),
      ),
      { key: 'amount', label: 'Total ($)', type: 'number', required: true, min: 0.01 },
      choose('vendorId', 'Vendor', this.data.vendors(), service),
      { key: 'description', label: 'Description', type: 'textarea' },
    ];
    const association: FormField[] = [
      choose('truckId', 'Truck', this.data.trucks(), fuel),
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
        this.data.drivers().map((d) => ({ id: d.id, name: d.fullName })),
      ),
    ];
    if (fuel) {
      expense.push(
        { key: 'gallons', label: 'Gallons', type: 'number', required: true, min: 0.01 },
        { key: 'price', label: 'Price / gallon ($)', type: 'number', min: 0 },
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
        key: 'paidByType',
        label: 'Who paid?',
        type: 'select',
        options: options([...PAID_BY]),
      },
      {
        key: 'adjustment',
        label: 'Driver adjustment',
        type: 'select',
        options: options(
          v.paidByType === 'DRIVER' ? ['NONE', 'REIMBURSE', 'DEDUCT'] : ['NONE', 'DEDUCT'],
        ),
      },
    ];
    if (v.paidByType === 'DRIVER' || v.adjustment !== 'NONE')
      payment.push(
        choose(
          'paidByDriverId',
          v.paidByType === 'DRIVER' ? 'Driver who paid' : 'Driver to deduct from',
          this.data.drivers().map((d) => ({ id: d.id, name: d.fullName })),
          true,
        ),
      );
    if (v.adjustment !== 'NONE')
      payment.push({ key: 'percent', label: 'Adjustment (%)', type: 'number', min: 0, max: 100 });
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
      'paidByDriverId',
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
    return v.adjustment === 'NONE' ? 0 : money((v.amount * v.percent) / 100);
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
      const receiptDocumentId = undefined;
      const draft: Partial<Expense> = {
        categoryId: v.categoryId,
        subcategoryId: v.subcategoryId || undefined,
        amount: v.amount,
        date: v.date,
        vendorId: v.vendorId || undefined,
        truckId: v.truckId || undefined,
        trailerId: v.trailerId || undefined,
        tripId: v.tripId || undefined,
        loadId: v.loadId || undefined,
        driverId:
          v.paidByType !== 'DRIVER' && v.adjustment !== 'NONE'
            ? v.paidByDriverId
            : v.driverId || undefined,
        description: v.description,
        receiptDocumentId,
        paidByType: v.paidByType as Expense['paidByType'],
        paidByDriverId: v.paidByType === 'DRIVER' ? v.paidByDriverId || undefined : undefined,
        driverAdjustmentType: v.adjustment as Expense['driverAdjustmentType'],
        driverAdjustmentPercent: v.percent,
      };
      if (fuel)
        await this.data.addFuel(
          {
            truckId: v.truckId,
            driverId: v.driverId,
            vendorId: v.vendorId,
            date: v.date,
            city: v.city,
            state: v.state.toUpperCase(),
            gallons: v.gallons,
            pricePerGallon: v.amount / v.gallons,
            fuelType: v.fuelType,
            odometer: v.odometer,
            tripId: v.tripId || undefined,
            loadId: v.loadId || undefined,
            receiptDocumentId,
          },
          draft,
        );
      else if (service)
        await this.data.addMaintenance(
          {
            truckId: v.truckId || undefined,
            trailerId: v.trailerId || undefined,
            serviceType: v.serviceType,
            description: v.description,
            serviceDate: v.date,
            cost: v.amount,
            odometer: v.odometer,
            vendorId: v.vendorId,
            nextDueMiles: v.nextDueMiles || undefined,
            nextDueDate: v.nextDueDate || undefined,
            documentId: receiptDocumentId,
          },
          draft,
        );
      else await this.data.addExpense(draft);
    }, 'Expense saved.');
  }
}
