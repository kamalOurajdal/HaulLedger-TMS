import { recordOption } from '../../../shared/forms/form-schema';
import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { map } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionForm } from '../../../shared/forms/action-form';
import { FormField, FormFields, FormSection } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { calendarDate, compact, decimalString, isoDate } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { ExpenseCategoriesService } from '../../expense-categories/expense-categories.service';
import {
  ExpenseChargeEditor,
  expenseChargeForm,
  expenseChargeInput,
} from '../../expenses/expense-charge-editor/expense-charge-editor';
import { Expense } from '../../expenses/expenses.models';
import { TrailersService } from '../../trailers/trailers.service';
import { TrucksService } from '../../trucks/trucks.service';
import { VendorsService } from '../../vendors/vendors.service';
import { MaintenanceRecord, MaintenanceSchedule } from '../maintenance.models';
import { MaintenanceService } from '../maintenance.service';
import {
  repeatLabel,
  ScheduleFields,
  scheduleForm,
  scheduleInput,
} from '../schedule-fields/schedule-fields';

@Component({
  selector: 'app-maintenance-form',
  imports: [
    CommonModule,
    FormFields,
    FormShell,
    ExpenseChargeEditor,
    ButtonModule,
    ReactiveFormsModule,
    ToggleSwitchModule,
    ScheduleFields,
  ],
  templateUrl: './maintenance-form.html',
})
export class MaintenanceForm extends ActionForm {
  private readonly service = inject(MaintenanceService);
  private readonly auth = inject(AuthStore);
  private readonly trucks = inject(TrucksService);
  private readonly trailers = inject(TrailersService);
  private readonly vendors = inject(VendorsService);
  private readonly categories = inject(ExpenseCategoriesService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly editing = this.actions.title().startsWith('Edit');
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly record = signal<MaintenanceRecord | undefined>(undefined);
  readonly schedule = signal<MaintenanceSchedule | undefined>(undefined);
  private defaultCategory = '';
  readonly planning = scheduleForm();
  readonly repeatLabel = repeatLabel;
  readonly charges = new FormArray<ReturnType<typeof expenseChargeForm>>([]);
  readonly form = this.fb.group(
    {
      serviceType: [String(this.actions.values['serviceType'] ?? ''), Validators.required],
      serviceDate: [new Date(), Validators.required],
      truckId: [String(this.actions.values['truckId'] ?? '')],
      trailerId: [String(this.actions.values['trailerId'] ?? '')],
      vendorId: [String(this.actions.values['vendorId'] ?? '')],
      description: [''],
      odometer: this.fb.control<number | null>(null, Validators.min(0)),
      scheduleEnabled: [false],
      planning: this.planning,
      expenses: this.charges,
    },
    {
      validators: (form) =>
        !!form.get('truckId')?.value !== !!form.get('trailerId')?.value
          ? null
          : { equipment: true },
    },
  );
  readonly sections: FormSection[] = [
    {
      label: 'Work performed',
      fields: [],
      controls: [
        'serviceType',
        'serviceDate',
        'truckId',
        'trailerId',
        'vendorId',
        'odometer',
        'description',
        'planning',
      ],
    },
    { label: 'Expenses', fields: [], controls: ['expenses'] },
  ];
  constructor() {
    super();
    this.planning.disable();
    this.form.controls.scheduleEnabled.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((enabled) => {
        if (enabled) this.planning.enable();
        else this.planning.disable();
      });
    this.sections[0].fields = this.fields();
    void this.load();
  }
  fields(): FormField[] {
    const row = this.record() ?? this.schedule();
    return [
      { key: 'serviceType', label: 'Service / repair', required: true },
      { key: 'serviceDate', label: 'Service date', type: FieldType.Date, required: true },
      {
        key: 'truckId',
        label: 'Truck',
        type: FieldType.Select,
        options: row?.truck ? [{ value: row.truck.id, label: row.truck.unitNumber }] : [],
        loadOption: (value) => this.trucks.get(value).pipe(map(recordOption)),
        loadOptions: (search) =>
          this.trucks
            .list({ search, pageSize: 100 })
            .pipe(map((p) => p.data.map((r) => ({ value: r.id, label: r.unitNumber })))),
      },
      {
        key: 'trailerId',
        label: 'Trailer',
        type: FieldType.Select,
        options: row?.trailer ? [{ value: row.trailer.id, label: row.trailer.unitNumber }] : [],
        loadOption: (value) => this.trailers.get(value).pipe(map(recordOption)),
        loadOptions: (search) =>
          this.trailers
            .list({ search, pageSize: 100 })
            .pipe(map((p) => p.data.map((r) => ({ value: r.id, label: r.unitNumber })))),
      },
      {
        key: 'vendorId',
        label: 'Service provider',
        type: FieldType.Select,
        options: this.record()?.vendor
          ? [{ value: this.record()!.vendor!.id, label: this.record()!.vendor!.name }]
          : [],
        loadOption: (value) => this.vendors.get(value).pipe(map(recordOption)),
        loadOptions: (search) =>
          this.vendors
            .list({ search, purpose: 'available', pageSize: 100 })
            .pipe(map((p) => p.data.map((r) => ({ value: r.id, label: r.name })))),
      },
      { key: 'odometer', label: 'Odometer', type: FieldType.Number, min: 0 },
      { key: 'description', label: 'Work notes', type: FieldType.Textarea },
    ];
  }
  async load() {
    this.loading.set(true);
    this.loadError.set('');
    const company = this.auth.company()?.id;
    try {
      const categories = await this.execute(
        this.categories.list({ purpose: 'available', pageSize: 100 }),
      );
      this.defaultCategory = categories.data.find((c) => c.systemKey === 'MAINTENANCE')?.id ?? '';
      if (this.editing) {
        const row = await this.execute(this.service.get(this.actions.context));
        if (company !== this.auth.company()?.id) return;
        this.record.set(row);
        this.form.patchValue({
          serviceType: row.serviceType,
          serviceDate: calendarDate(row.serviceDate)!,
          truckId: row.truckId ?? '',
          trailerId: row.trailerId ?? '',
          vendorId: row.vendorId ?? '',
          description: row.description ?? '',
          odometer: row.odometer == null ? null : Number(row.odometer),
          scheduleEnabled:
            !row.schedule?.deletedAt &&
            row.schedule?.status !== 'INACTIVE' &&
            !!(
              row.nextDueMiles != null ||
              row.nextDueDate ||
              row.intervalMiles ||
              row.intervalValue
            ),
        });
        this.planning.patchValue({
          nextDueMiles: row.nextDueMiles == null ? null : Number(row.nextDueMiles),
          nextDueDate: calendarDate(row.nextDueDate),
          intervalMiles: row.intervalMiles ?? null,
          intervalValue: row.intervalValue ?? null,
          intervalUnit: row.intervalUnit ?? 'DAYS',
        });
        this.charges.clear();
        for (const expense of row.expenses) {
          const group = expenseChargeForm(expense);
          if (expense.lifecycle?.delete?.allowed === false) group.disable();
          this.charges.push(group);
        }
        this.sections[0].fields = this.fields();
        this.form.markAsPristine();
        if (this.actions.values['addExpense']) {
          this.addExpense();
          this.wizard.step.set(1);
        }
      } else if (this.actions.values['scheduleId']) {
        const schedule = await this.execute(
          this.service.getSchedule(String(this.actions.values['scheduleId'])),
        );
        if (company !== this.auth.company()?.id) return;
        if (schedule.status !== 'ACTIVE') throw new Error('This maintenance schedule is inactive.');
        this.schedule.set(schedule);
        this.form.patchValue({
          serviceType: schedule.serviceType,
          truckId: schedule.truckId ?? '',
          trailerId: schedule.trailerId ?? '',
          scheduleEnabled: !!(schedule.intervalMiles || schedule.intervalValue),
          odometer:
            schedule.truck?.currentOdometer == null ? null : Number(schedule.truck.currentOdometer),
        });
        this.planning.patchValue({
          intervalMiles: schedule.intervalMiles ?? null,
          intervalValue: schedule.intervalValue ?? null,
          intervalUnit: schedule.intervalUnit ?? 'DAYS',
        });
        this.sections[0].fields = this.fields();
      } else if (this.actions.values['sourceInboxId']) {
        this.addExpense();
        this.charges.at(0).patchValue({ amount: Number(this.actions.values['amount'] ?? 0) });
      }
    } catch (error) {
      this.loadError.set((error as Error).message);
    } finally {
      this.loading.set(false);
    }
  }
  original(id: string): Expense | undefined {
    return this.record()?.expenses.find((e) => e.id === id);
  }
  addExpense() {
    const group = expenseChargeForm(undefined, this.form.controls.serviceDate.value);
    group.patchValue({
      categoryId: this.defaultCategory,
      vendorId: this.form.controls.vendorId.value,
    });
    this.charges.push(group);
    this.form.markAsDirty();
  }
  removeExpense(index: number) {
    this.charges.removeAt(index);
    this.form.markAsDirty();
  }
  total() {
    return (
      this.charges.controls.reduce(
        (cents, group) => cents + Math.round(Number(group.controls.amount.value || 0) * 100),
        0,
      ) / 100
    );
  }
  protected override canSave(): boolean {
    return !(this.loading() || this.loadError());
  }

  protected override get successMessage(): string {
    return 'Maintenance saved.';
  }

  protected override async saveRecord() {
    const v = this.form.getRawValue();
    const plan = v.scheduleEnabled ? scheduleInput(this.planning) : undefined;
    const values = compact({
      serviceType: v.serviceType,
      serviceDate: isoDate(v.serviceDate)!,
      truckId: v.truckId || (this.editing ? null : undefined),
      trailerId: v.trailerId || (this.editing ? null : undefined),
      vendorId: v.vendorId || (this.editing ? null : undefined),
      description: v.description,
      odometer: decimalString(v.odometer) ?? (this.editing ? null : undefined),
      scheduleEnabled: v.scheduleEnabled,
      nextDueMiles: plan?.nextDueMiles ?? (this.editing ? null : undefined),
      nextDueDate: plan?.nextDueDate ?? (this.editing ? null : undefined),
      intervalMiles: plan?.intervalMiles ?? (this.editing || this.schedule() ? null : undefined),
      intervalValue: plan?.intervalValue ?? (this.editing || this.schedule() ? null : undefined),
      intervalUnit: plan?.intervalUnit,
    });
    if (this.editing) {
      const expenses = this.charges.controls.map((group) =>
        group.controls.id.value && !group.dirty
          ? { id: group.controls.id.value }
          : {
              ...expenseChargeInput(group),
              ...(group.controls.id.value ? { id: group.controls.id.value } : {}),
            },
      );
      await this.execute(this.service.update(this.actions.context, { ...values, expenses }));
    } else {
      await this.execute(
        this.service.create({
          ...values,
          scheduleId: this.schedule()?.id,
          sourceInboxId: this.actions.values['sourceInboxId']
            ? String(this.actions.values['sourceInboxId'])
            : undefined,
          expenses: this.charges.controls.map(expenseChargeInput),
        }),
      );
    }
  }
}
