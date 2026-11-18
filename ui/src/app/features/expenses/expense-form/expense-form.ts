import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { firstValueFrom, map, skip, takeUntil, tap } from 'rxjs';

import { AuthStore } from '../../../core/auth/auth-store';
import { FUEL_TYPES, PAID_BY } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { money } from '../../../domain/utils/money';
import { FormMode, injectFormDialogData } from '../../../shared/forms/form-dialog-data';
import { FormField, FormFields, FormSection, options } from '../../../shared/forms/form-fields';
import { optionRecords, recordOption, recordOptionsPage } from '../../../shared/forms/form-schema';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { calendarDate, compact, decimalString, isoDate } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { Driver } from '../../drivers/drivers.models';
import { DriversService } from '../../drivers/drivers.service';
import { ExpenseCategory } from '../../expense-categories/expense-categories.models';
import { ExpenseCategoriesService } from '../../expense-categories/expense-categories.service';
import { CreateFuelInput } from '../../fuel/fuel.models';
import { FuelService } from '../../fuel/fuel.service';
import { MaintenanceService } from '../../maintenance/maintenance.service';
import { Trailer } from '../../trailers/trailers.models';
import { TrailersService } from '../../trailers/trailers.service';
import { Trip } from '../../trips/trips.models';
import { LoadsService } from '../../loads/loads.service';
import { TripsService } from '../../trips/trips.service';
import { Truck } from '../../trucks/trucks.models';
import { TrucksService } from '../../trucks/trucks.service';
import { Vendor } from '../../vendors/vendors.models';
import { VendorsService } from '../../vendors/vendors.service';
import { Expense, CreateExpenseInput } from '../expenses.models';
import { ExpensesService } from '../expenses.service';

@Component({
  providers: [FormWorkflow],
  selector: 'app-expense-form',
  imports: [CommonModule, FormFields, FormShell],
  templateUrl: './expense-form.html',
})
export class ExpenseForm {
  protected get fuelEntry(): boolean {
    return false;
  }
  readonly actions = inject(ActionsService);
  readonly dialogData = injectFormDialogData<
    ReturnType<ExpenseForm['form']['getRawValue']> & { sourceInboxId?: string; vendor?: string }
  >();
  readonly recordId = this.dialogData.recordId ?? '';
  readonly editing = this.dialogData.mode === FormMode.Edit;
  readonly initializing = signal(false);
  readonly initializationError = signal('');
  private original?: Expense;
  private get originalFuel() {
    return this.original?.fuelTransaction_expense?.find((fuel) => !fuel.deletedAt);
  }
  private readonly loadsService = inject(LoadsService);
  private readonly destroyRef = inject(DestroyRef);
  private maintenanceService = inject(MaintenanceService);
  private fuelService = inject(FuelService);
  data = inject(ExpensesService);
  readonly auth = inject(AuthStore);
  private readonly companyChanges = toObservable(this.auth.company);

  private readonly driversService = inject(DriversService);
  readonly driversOptionRows = signal<Driver[]>([]);
  readonly readDrivers = computed<Driver[]>(() => this.driversOptionRows());
  private readonly expenseCategoriesService = inject(ExpenseCategoriesService);
  readonly expenseCategoriesOptionRows = signal<ExpenseCategory[]>([]);
  readonly readExpenseCategories = computed<ExpenseCategory[]>(() =>
    this.expenseCategoriesOptionRows(),
  );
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
  readonly driversOptionsRequest = (search: string, page: number, pageSize: number) =>
    this.driversService.list({ search, page, pageSize }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.driversOptionRows.update((rows) => optionRecords(rows, page))),
    );
  readonly expenseCategoriesOptionsRequest = (search: string, page: number, pageSize: number) =>
    this.expenseCategoriesService.list({ search, scope: 'available', page, pageSize }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.expenseCategoriesOptionRows.update((rows) => optionRecords(rows, page))),
    );
  readonly trailersOptionsRequest = (search: string, page: number, pageSize: number) =>
    this.trailersService.list({ search, page, pageSize }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.trailersOptionRows.update((rows) => optionRecords(rows, page))),
    );
  readonly tripsOptionsRequest = (search: string, page: number, pageSize: number) =>
    this.tripsService.list({ search, page, pageSize }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.tripsOptionRows.update((rows) => optionRecords(rows, page))),
    );
  readonly trucksOptionsRequest = (search: string, page: number, pageSize: number) =>
    this.trucksService.list({ search, page, pageSize }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.trucksOptionRows.update((rows) => optionRecords(rows, page))),
    );
  readonly vendorsOptionsRequest = (search: string, page: number, pageSize: number) =>
    this.vendorsService.list({ search, scope: 'available', page, pageSize }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.vendorsOptionRows.update((rows) => optionRecords(rows, page))),
    );

  private expensesService = inject(ExpensesService);
  fb = inject(FormBuilder).nonNullable;
  form = this.fb.group({
    date: [new Date(), Validators.required],
    categoryId: [
      this.fuelEntry
        ? (this.readExpenseCategories().find((c) => c.systemKey === 'FUEL')?.id ?? '')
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
  readonly wizard = inject(FormWorkflow);
  receipt = '';
  constructor() {
    this.wizard.init(this.form, this.sections);
    if (this.dialogData.mode === FormMode.Create && this.dialogData.values) {
      this.form.patchValue(this.dialogData.values, { emitEvent: false });
    }
    this.form.patchValue({
      truckId: String(this.dialogData.values?.truckId ?? ''),
      trailerId: String(this.dialogData.values?.trailerId ?? ''),
      tripId: String(this.dialogData.values?.tripId ?? ''),
      loadId: String(this.dialogData.values?.loadId ?? ''),
      driverId: String(this.dialogData.values?.driverId ?? ''),
      vendorId: String(this.dialogData.values?.vendorId ?? ''),
      serviceType: String(this.dialogData.values?.serviceType ?? ''),
    });
    this.form.controls.tripId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((id) => {
        if (id) this.form.controls.loadId.setValue('', { emitEvent: false });
        const t = this.readTrips().find((t) => t.id === id);
        if (t)
          this.form.patchValue(
            {
              truckId: t.truckId ?? '',
              trailerId: this.isMaintenance() ? '' : t.trailerId || '',
              driverId: t.driverId ?? '',
            },
            { emitEvent: false },
          );
        this.configure();
      });
    this.form.controls.loadId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((id) => {
        if (id) this.form.controls.tripId.setValue('', { emitEvent: false });
      });
    if (this.editing) void this.load();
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
    const hints = this.dialogData.values ?? {};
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
    effect(() => {
      this.auth.company();
      this.driversOptionRows.set([]);
      this.expenseCategoriesOptionRows.set([]);
      this.trailersOptionRows.set([]);
      this.tripsOptionRows.set([]);
      this.trucksOptionRows.set([]);
      this.vendorsOptionRows.set([]);
    });
  }
  isFuel() {
    return this.fuelEntry || this.readCategoryKey(this.form.controls.categoryId.value) === 'FUEL';
  }
  isMaintenance() {
    return this.readCategoryKey(this.form.controls.categoryId.value) === 'MAINTENANCE';
  }
  configure() {
    const v = this.form.getRawValue(),
      fuel = this.editing ? !!this.originalFuel : this.isFuel(),
      maintenance = !this.editing && this.isMaintenance(),
      service = maintenance && v.maintenanceType === 'SERVICE';
    const choose = (
      key: string,
      label: string,
      rows: { id: string; name: string }[],
      required = false,
    ): FormField => ({
      key,
      label,
      type: FieldType.Select,
      required,
      options: rows.map((r) => ({ value: r.id, label: r.name })),
    });
    const expense: FormField[] = [
      { key: 'date', label: 'Date', type: FieldType.Date, required: true },
      {
        ...choose(
          'categoryId',
          'Category',
          this.readExpenseCategories().filter((c) => c.active),
          true,
        ),
        loadOption: (value) => this.expenseCategoriesService.get(value).pipe(map(recordOption)),
        loadOptions: (search, page, pageSize) =>
          this.expenseCategoriesOptionsRequest(search, page, pageSize).pipe(map(recordOptionsPage)),
      },
      { key: 'amount', label: 'Total ($)', type: FieldType.Number, required: true, min: 0.01 },
      {
        ...choose('vendorId', 'Vendor', this.readVendors(), service),
        loadOption: (value) => this.vendorsService.get(value).pipe(map(recordOption)),
        loadOptions: (search, page, pageSize) =>
          this.vendorsOptionsRequest(search, page, pageSize).pipe(map(recordOptionsPage)),
      },
      { key: 'description', label: 'Description', type: FieldType.Textarea },
    ];
    const association: FormField[] = [
      {
        ...choose(
          'truckId',
          'Truck',
          this.readTrucks().map((t) => ({ id: t.id, name: t.unitNumber })),
          fuel,
        ),
        loadOption: (value) => this.trucksService.get(value).pipe(map(recordOption)),
        loadOptions: (search, page, pageSize) =>
          this.trucksOptionsRequest(search, page, pageSize).pipe(map(recordOptionsPage)),
      },
      {
        ...choose(
          'trailerId',
          'Trailer',
          this.readTrailers().map((t) => ({ id: t.id, name: t.unitNumber })),
        ),
        loadOption: (value) => this.trailersService.get(value).pipe(map(recordOption)),
        loadOptions: (search, page, pageSize) =>
          this.trailersOptionsRequest(search, page, pageSize).pipe(map(recordOptionsPage)),
      },
      {
        key: 'loadId',
        label: 'Load',
        type: FieldType.Select,
        hint: 'Choose a Load or a Trip. Selecting one clears the other.',
        loadOption: (id) => this.loadsService.get(id).pipe(map(recordOption)),
        loadOptions: (search, page, pageSize) =>
          this.loadsService.list({ search, page, pageSize }).pipe(map(recordOptionsPage)),
      },
      {
        ...choose(
          'tripId',
          'Trip',
          this.readTrips().map((t) => ({ id: t.id, name: t.tripNumber })),
        ),
        loadOption: (value) => this.tripsService.get(value).pipe(map(recordOption)),
        loadOptions: (search, page, pageSize) =>
          this.tripsOptionsRequest(search, page, pageSize).pipe(map(recordOptionsPage)),
      },
      {
        ...choose(
          'driverId',
          'Driver',
          this.readDrivers().map((d) => ({
            id: d.id,
            name: d.name || d.firstName + ' ' + d.lastName,
          })),
        ),
        loadOption: (value) => this.driversService.get(value).pipe(map(recordOption)),
        loadOptions: (search, page, pageSize) =>
          this.driversOptionsRequest(search, page, pageSize).pipe(map(recordOptionsPage)),
      },
    ];
    if (fuel) {
      expense.push(
        { key: 'gallons', label: 'Gallons', type: FieldType.Number, required: true, min: 0.01 },
        { key: 'pricePerGallon', label: 'Price / gallon ($)', type: FieldType.Number, min: 0 },
      );
      association.push(
        { key: 'city', label: 'Purchase city', required: true },
        { key: 'state', label: 'Purchase state', required: true },
        {
          key: 'fuelType',
          label: 'Fuel type',
          type: FieldType.Select,
          options: options([...FUEL_TYPES]),
        },
        { key: 'odometer', label: 'Odometer', type: FieldType.Number, min: 0 },
      );
    }
    if (maintenance) {
      expense.push({
        key: 'maintenanceType',
        label: 'Maintenance type',
        type: FieldType.Select,
        options: [
          { value: 'SERVICE', label: 'Service / Repair' },
          { value: 'PARTS', label: 'Parts / Supplies Only' },
        ],
      });
      if (service)
        association.push(
          { key: 'serviceType', label: 'Service type', required: true },
          { key: 'odometer', label: 'Service odometer', type: FieldType.Number, min: 0 },
          { key: 'nextDueMiles', label: 'Next due mileage', type: FieldType.Number, min: 0 },
          { key: 'nextDueDate', label: 'Next due date', type: FieldType.Date },
        );
    }
    const payment: FormField[] = [
      {
        key: 'paidBy',
        label: 'Who paid?',
        type: FieldType.Select,
        options: options([...PAID_BY]),
      },
      {
        key: 'driverAdjustmentType',
        label: 'Driver adjustment',
        type: FieldType.Select,
        options: options(
          v.paidBy === 'DRIVER' ? ['NONE', 'REIMBURSE', 'DEDUCT'] : ['NONE', 'DEDUCT'],
        ),
      },
    ];
    if (v.paidBy === 'DRIVER' || v.driverAdjustmentType !== 'NONE')
      payment.push({
        ...choose(
          'driverId',
          v.paidBy === 'DRIVER' ? 'Driver who paid' : 'Driver to deduct from',
          this.readDrivers().map((d) => ({
            id: d.id,
            name: d.name || d.firstName + ' ' + d.lastName,
          })),
          true,
        ),
        loadOption: (value) => this.driversService.get(value).pipe(map(recordOption)),
        loadOptions: (search, page, pageSize) =>
          this.driversOptionsRequest(search, page, pageSize).pipe(map(recordOptionsPage)),
      });
    if (v.driverAdjustmentType !== 'NONE')
      payment.push({
        key: 'driverAdjustmentPercent',
        label: 'Adjustment (%)',
        type: FieldType.Number,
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
  async load() {
    if (!this.recordId || this.form.dirty) return;
    this.initializing.set(true);
    this.initializationError.set('');
    try {
      const row = await firstValueFrom(
        this.expensesService.get(this.recordId).pipe(takeUntilDestroyed(this.destroyRef)),
      );
      if (this.form.dirty)
        throw new Error('The form changed while loading. Close and open it again.');
      this.original = row;
      if (row.category) this.expenseCategoriesOptionRows.update((rows) => [...rows, row.category!]);
      const adj = row.driverExpenseAdjustment_expense?.find((entry) => entry.type !== 'NONE');
      this.form.patchValue(
        {
          categoryId: row.categoryId,
          date: calendarDate(row.date)!,
          amount: Number(row.amount),
          description: row.description ?? '',
          vendorId: row.vendorId ?? '',
          truckId: row.truckId ?? '',
          trailerId: row.trailerId ?? '',
          tripId: row.tripId ?? '',
          loadId: row.loadId ?? '',
          driverId: row.driverId ?? '',
          paidBy: row.paidBy,
          driverAdjustmentType: adj?.type ?? 'NONE',
          driverAdjustmentPercent: Number(adj?.percentage ?? 100),
        },
        { emitEvent: false },
      );
      const fuel = this.originalFuel;
      if (fuel) {
        this.form.patchValue(
          {
            gallons: Number(fuel.gallons),
            pricePerGallon: Number(fuel.pricePerGallon),
            city: fuel.city ?? '',
            state: fuel.state ?? '',
            fuelType: fuel.fuelType,
            odometer: Number(fuel.odometer ?? 0),
          },
          { emitEvent: false },
        );
        // Fuel owns its category and description; editing its expense must keep the operation coherent.
        this.form.controls.categoryId.disable({ emitEvent: false });
        this.form.controls.description.disable({ emitEvent: false });
        this.form.controls.trailerId.disable({ emitEvent: false });
      }
      this.configure();
      this.form.markAsPristine();
    } catch (error) {
      this.initializationError.set(
        error instanceof Error ? error.message : 'Unable to load expense.',
      );
    } finally {
      this.initializing.set(false);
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
    if (this.initializing() || this.initializationError()) return;
    return this.wizard.submit(async () => {
      if (this.receipt)
        throw Error('File uploads are unavailable. Save the expense without an attachment.');
      const v = this.form.getRawValue(),
        fuel = this.editing ? !!this.originalFuel : this.isFuel(),
        service = this.isMaintenance() && v.maintenanceType === 'SERVICE';
      if (!this.editing && service && !!v.truckId === !!v.trailerId)
        throw Error('Select exactly one truck or trailer for this service.');
      const shared = compact({
        sourceInboxId: this.dialogData.values?.sourceInboxId
          ? String(this.dialogData.values?.sourceInboxId)
          : undefined,
        vendorId: v.vendorId || undefined,
        truckId: v.truckId || undefined,
        tripId: v.tripId || undefined,
        loadId: v.loadId || undefined,
        driverId: v.driverId || undefined,
        paidBy: v.paidBy as CreateExpenseInput['paidBy'],
        driverAdjustmentType: v.driverAdjustmentType as CreateExpenseInput['driverAdjustmentType'],
        driverAdjustmentPercent: decimalString(v.driverAdjustmentPercent),
      });
      if (this.editing && this.originalFuel) {
        await firstValueFrom(
          this.fuelService
            .update(this.originalFuel.id, {
              ...shared,
              tripId: v.tripId || null,
              loadId: v.loadId || null,
              truckId: v.truckId,
              date: isoDate(v.date)!,
              city: v.city,
              state: v.state.toUpperCase(),
              gallons: decimalString(v.gallons, 3)!,
              pricePerGallon: decimalString(v.amount / v.gallons, 4)!,
              totalAmount: decimalString(v.amount),
              fuelType: v.fuelType as CreateFuelInput['fuelType'],
              odometer: decimalString(v.odometer),
              expectedUpdatedAt: this.originalFuel.updatedAt,
            })
            .pipe(takeUntilDestroyed(this.destroyRef)),
        );
      } else if (this.editing) {
        await firstValueFrom(
          this.expensesService
            .update(this.recordId, {
              ...shared,
              tripId: v.tripId || null,
              loadId: v.loadId || null,
              trailerId: v.trailerId || undefined,
              categoryId: v.categoryId,
              amount: decimalString(v.amount)!,
              date: isoDate(v.date)!,
              description: v.description,
              expectedUpdatedAt: this.original?.updatedAt,
            })
            .pipe(takeUntilDestroyed(this.destroyRef)),
        );
      } else if (fuel)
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
            .pipe(takeUntilDestroyed(this.destroyRef)),
        );
      else if (service)
        await firstValueFrom(
          this.maintenanceService
            .create({
              sourceInboxId: shared.sourceInboxId,
              truckId: v.truckId || undefined,
              vendorId: v.vendorId || undefined,
              trailerId: v.trailerId || undefined,
              serviceType: v.serviceType || 'Parts / supplies',
              description: v.description,
              serviceDate: isoDate(v.date)!,
              expenses: [
                {
                  categoryId: v.categoryId,
                  vendorId: v.vendorId || undefined,
                  tripId: v.tripId || undefined,
                  loadId: v.loadId || undefined,
                  driverId: v.driverId || undefined,
                  paidBy: shared.paidBy,
                  driverAdjustmentType: shared.driverAdjustmentType,
                  driverAdjustmentPercent: shared.driverAdjustmentPercent,
                  description: v.description,
                  date: isoDate(v.date)!,
                  amount: decimalString(v.amount)!,
                },
              ],
              odometer: decimalString(v.odometer),
              nextDueMiles: v.nextDueMiles ? decimalString(v.nextDueMiles) : undefined,
              nextDueDate: isoDate(v.nextDueDate),
            })
            .pipe(takeUntilDestroyed(this.destroyRef)),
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
            .pipe(takeUntilDestroyed(this.destroyRef)),
        );
    }, 'Expense saved.');
  }
}
