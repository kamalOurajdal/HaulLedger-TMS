import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { firstValueFrom, map, skip, takeUntil, tap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { FUEL_TYPES, PAID_BY } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { money } from '../../../domain/utils/money';
import { FormField, FormFields, FormSection, options } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { compact, decimalString, isoDate } from '../../../shared/forms/input-values';
import { recordLabel } from '../../../shared/utils/view-rows';
import { Driver } from '../../drivers/drivers.models';
import { DriversService } from '../../drivers/drivers.service';
import { ExpenseCategory } from '../../expense-categories/expense-categories.models';
import { ExpenseCategoriesService } from '../../expense-categories/expense-categories.service';
import { CreateFuelInput } from '../../fuel/fuel.models';
import { FuelService } from '../../fuel/fuel.service';
import { Load } from '../../loads/loads.models';
import { LoadsService } from '../../loads/loads.service';
import { MaintenanceService } from '../../maintenance/maintenance.service';
import { Trailer } from '../../trailers/trailers.models';
import { TrailersService } from '../../trailers/trailers.service';
import { Trip } from '../../trips/trips.models';
import { TripsService } from '../../trips/trips.service';
import { Truck } from '../../trucks/trucks.models';
import { TrucksService } from '../../trucks/trucks.service';
import { Vendor } from '../../vendors/vendors.models';
import { VendorsService } from '../../vendors/vendors.service';
import { CreateExpenseInput } from '../expenses.models';
import { ExpensesService } from '../expenses.service';

@Component({
  selector: 'app-expense-form',
  imports: [CommonModule, FormFields, FormShell],
  templateUrl: './expense-form.html',
})
export class ExpenseForm {
  private readonly commandDestroy = inject(DestroyRef);
  private maintenanceService = inject(MaintenanceService);
  private fuelService = inject(FuelService);
  private readonly dialogActions = inject(ActionsService);
  data = inject(ExpensesService);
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
  private readonly resetChoices = effect(() => {
    this.auth.company();
    this.driversOptionRows.set([]);
    this.expenseCategoriesOptionRows.set([]);
    this.loadsOptionRows.set([]);
    this.trailersOptionRows.set([]);
    this.tripsOptionRows.set([]);
    this.trucksOptionRows.set([]);
    this.vendorsOptionRows.set([]);
  });
  private readonly driversService = inject(DriversService);
  readonly driversOptionRows = signal<Driver[]>([]);
  readonly readDrivers = computed<Driver[]>(() => this.driversOptionRows());
  private readonly expenseCategoriesService = inject(ExpenseCategoriesService);
  readonly expenseCategoriesOptionRows = signal<ExpenseCategory[]>([]);
  readonly readExpenseCategories = computed<ExpenseCategory[]>(() =>
    this.expenseCategoriesOptionRows(),
  );
  private readonly loadsService = inject(LoadsService);
  readonly loadsOptionRows = signal<Load[]>([]);
  readonly readLoads = computed<Load[]>(() => this.loadsOptionRows());
  private readonly trailersService = inject(TrailersService);
  readonly trailersOptionRows = signal<Trailer[]>([]);
  readonly readTrailers = computed<Trailer[]>(() => this.trailersOptionRows());
  private readonly tripsService = inject(TripsService);
  readonly tripsOptionRows = signal<Trip[]>([]);
  readonly readTrips = computed<Trip[]>(() => this.tripsOptionRows());
  private readonly trucksService = inject(TrucksService);
  readonly trucksOptionRows = signal<Truck[]>([]);
  readonly readTrucks = computed<Truck[]>(() => this.trucksOptionRows());
  private readonly vendorsService = inject(VendorsService);
  readonly vendorsOptionRows = signal<Vendor[]>([]);
  readonly readVendors = computed<Vendor[]>(() => this.vendorsOptionRows());
  readCategoryKey(id: string | null | undefined): string {
    const c = this.readExpenseCategories().find((c) => c.id === id);
    return c?.systemKey ?? (c?.parentId ? this.readCategoryKey(c.parentId) : '');
  }
  readGetDriver(id: string) {
    return this.readDrivers().find((d) => d.id === id);
  }
  readLoadAssignment(id: string) {
    const links = this.readLoads().find((l) => l.id === id)?.tripLoad_load ?? [];
    return (
      links.find((l) => !['REMOVED', 'COMPLETED'].includes(l.status)) ??
      links.find((l) => l.status === 'COMPLETED')
    );
  }
  readLoadTrip(id: string) {
    return this.readLoadAssignment(id)?.trip;
  }
  readTripLoads(id: string) {
    return (
      this.readTrips()
        .find((t) => t.id === id)
        ?.tripLoad_trip?.filter((l) => l.status !== 'REMOVED')
        .flatMap((l) => (l.load ? [l.load] : [])) ?? []
    );
  }
  readonly driversOptionsRequest = (search: string) =>
    this.driversService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.driversOptionRows.set(page.data)),
    );
  readonly expenseCategoriesOptionsRequest = (search: string) =>
    this.expenseCategoriesService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.expenseCategoriesOptionRows.set(page.data)),
    );
  readonly loadsOptionsRequest = (search: string) =>
    this.loadsService
      .list({ search, tripId: this.form.controls.tripId.value || undefined, pageSize: 100 })
      .pipe(
        takeUntil(this.companyChanges.pipe(skip(1))),
        tap((page) => this.loadsOptionRows.set(page.data)),
      );
  readonly trailersOptionsRequest = (search: string) =>
    this.trailersService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.trailersOptionRows.set(page.data)),
    );
  readonly tripsOptionsRequest = (search: string) =>
    this.tripsService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.tripsOptionRows.set(page.data)),
    );
  readonly trucksOptionsRequest = (search: string) =>
    this.trucksService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.trucksOptionRows.set(page.data)),
    );
  readonly vendorsOptionsRequest = (search: string) =>
    this.vendorsService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.vendorsOptionRows.set(page.data)),
    );

  private expensesService = inject(ExpensesService);
  a = inject(ActionsService);
  fb = inject(FormBuilder).nonNullable;
  form = this.fb.group({
    date: [new Date(), Validators.required],
    categoryId: [
      this.a.title() === 'Add Fuel'
        ? (this.readExpenseCategories().find((c) => c.systemKey === 'FUEL')?.id ?? '')
        : this.a.title().includes('Maintenance')
          ? (this.readExpenseCategories().find((c) => c.systemKey === 'MAINTENANCE')?.id ?? '')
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
    this.form.patchValue({
      truckId: String(this.a.values['truckId'] ?? ''),
      trailerId: String(this.a.values['trailerId'] ?? ''),
      tripId: String(this.a.values['tripId'] ?? ''),
      loadId: String(this.a.values['loadId'] ?? ''),
      driverId: String(this.a.values['driverId'] ?? ''),
      vendorId: String(this.a.values['vendorId'] ?? ''),
      serviceType: String(this.a.values['serviceType'] ?? ''),
    });
    this.form.controls.tripId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((id) => {
        const t = this.readTrips().find((t) => t.id === id);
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
    this.form.controls.loadId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((id) => {
        const t = this.readLoadTrip(id);
        if (t)
          this.form.patchValue(
            { tripId: t.id, truckId: t.truckId, driverId: t.driverId },
            { emitEvent: false },
          );
        this.configure();
      });
    for (const key of ['categoryId', 'maintenanceType', 'paidBy', 'driverAdjustmentType'] as const)
      this.form.controls[key].valueChanges
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.configure());
    this.form.controls.driverId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((id) => {
        const d = this.readGetDriver(id);
        if (d)
          this.form.controls.driverAdjustmentPercent.setValue(
            this.form.controls.driverAdjustmentType.value === 'DEDUCT'
              ? Number(d.defaultDeductionPercent ?? 100)
              : Number(d.defaultReimbursementPercent ?? 100),
          );
      });
    for (const key of ['gallons', 'pricePerGallon'] as const)
      this.form.controls[key].valueChanges
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => {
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
        vendorId: this.readVendors().find((v) => v.name === hints['vendor'])?.id || '',
      });
      this.form.markAsDirty();
    }
    this.configure();
  }
  isFuel() {
    return (
      this.a.title() === 'Add Fuel' ||
      this.readCategoryKey(this.form.controls.categoryId.value) === 'FUEL'
    );
  }
  isMaintenance() {
    return (
      this.a.title().includes('Maintenance') ||
      this.readCategoryKey(this.form.controls.categoryId.value) === 'MAINTENANCE'
    );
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
        this.readExpenseCategories().filter((c) => c.active),
        true,
      ),
      { key: 'amount', label: 'Total ($)', type: 'number', required: true, min: 0.01 },
      choose('vendorId', 'Vendor', this.readVendors(), service),
      { key: 'description', label: 'Description', type: 'textarea' },
    ];
    const association: FormField[] = [
      choose(
        'truckId',
        'Truck',
        this.readTrucks().map((t) => ({ id: t.id, name: t.unitNumber })),
        fuel,
      ),
      choose(
        'trailerId',
        'Trailer',
        this.readTrailers().map((t) => ({ id: t.id, name: t.unitNumber })),
      ),
      choose(
        'tripId',
        'Trip',
        this.readTrips().map((t) => ({ id: t.id, name: t.tripNumber })),
      ),
      choose(
        'loadId',
        'Load',
        (v.tripId ? this.readTripLoads(v.tripId) : this.readLoads()).map((l) => ({
          id: l.id,
          name: l.loadNumber,
        })),
      ),
      choose(
        'driverId',
        'Driver',
        this.readDrivers().map((d) => ({ id: d.id, name: d.firstName + ' ' + d.lastName })),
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
    if (this.readCategoryKey(v.categoryId) === 'SOFTWARE') {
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
          this.readDrivers().map((d) => ({ id: d.id, name: d.firstName + ' ' + d.lastName })),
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
    for (const section of this.sections)
      for (const field of section.fields) {
        switch (field.key) {
          case 'driverId':
            field.loadOptions = (search) =>
              this.driversOptionsRequest(search).pipe(
                map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
              );
            break;
          case 'categoryId':
            field.loadOptions = (search) =>
              this.expenseCategoriesOptionsRequest(search).pipe(
                map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
              );
            break;
          case 'loadId':
            field.loadOptions = (search) =>
              this.loadsOptionsRequest(search).pipe(
                map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
              );
            break;
          case 'trailerId':
            field.loadOptions = (search) =>
              this.trailersOptionsRequest(search).pipe(
                map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
              );
            break;
          case 'tripId':
            field.loadOptions = (search) =>
              this.tripsOptionsRequest(search).pipe(
                map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
              );
            break;
          case 'truckId':
            field.loadOptions = (search) =>
              this.trucksOptionsRequest(search).pipe(
                map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
              );
            break;
          case 'vendorId':
            field.loadOptions = (search) =>
              this.vendorsOptionsRequest(search).pipe(
                map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
              );
            break;
        }
      }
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
        await firstValueFrom(
          this.fuelService
            .create({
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
            })
            .pipe(takeUntilDestroyed(this.commandDestroy)),
        );
      else if (this.isMaintenance())
        await firstValueFrom(
          this.maintenanceService
            .create({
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
            })
            .pipe(takeUntilDestroyed(this.commandDestroy)),
        );
      else
        await firstValueFrom(
          this.expensesService
            .create({
              ...shared,
              trailerId: v.trailerId || undefined,
              categoryId: v.categoryId,
              amount: decimalString(v.amount)!,
              date: isoDate(v.date)!,
              description: v.description,
            })
            .pipe(takeUntilDestroyed(this.commandDestroy)),
        );
    }, 'Expense saved.');
  }
}
