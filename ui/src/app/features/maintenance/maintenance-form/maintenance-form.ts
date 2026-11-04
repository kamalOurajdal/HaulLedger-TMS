import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, Validators, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import {
  ScheduleFields,
  scheduleForm,
  scheduleInput,
  repeatLabel,
} from '../schedule-fields/schedule-fields';
import { firstValueFrom, map } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { FormField, FormFields, FormSection } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { calendarDate, compact, decimalString, isoDate } from '../../../shared/forms/input-values';
import {
  ExpenseChargeEditor,
  expenseChargeForm,
  expenseChargeInput,
} from '../../expenses/expense-charge-editor/expense-charge-editor';
import { Expense } from '../../expenses/expenses.models';
import { TrucksService } from '../../trucks/trucks.service';
import { TrailersService } from '../../trailers/trailers.service';
import { VendorsService } from '../../vendors/vendors.service';
import { ExpenseCategoriesService } from '../../expense-categories/expense-categories.service';
import { MaintenanceRecord, MaintenanceSchedule } from '../maintenance.models';
import { MaintenanceService } from '../maintenance.service';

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
export class MaintenanceForm {
  readonly a = inject(ActionsService);
  private readonly service = inject(MaintenanceService);
  private readonly auth = inject(AuthStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly trucks = inject(TrucksService);
  private readonly trailers = inject(TrailersService);
  private readonly vendors = inject(VendorsService);
  private readonly categories = inject(ExpenseCategoriesService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly editing = this.a.title().startsWith('Edit');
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
      serviceType: [String(this.a.values['serviceType'] ?? ''), Validators.required],
      serviceDate: [new Date(), Validators.required],
      truckId: [String(this.a.values['truckId'] ?? '')],
      trailerId: [String(this.a.values['trailerId'] ?? '')],
      vendorId: [String(this.a.values['vendorId'] ?? '')],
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
  readonly wizard = new FormWorkflow(this.form, this.sections, this.a);
  constructor() {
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
      { key: 'serviceDate', label: 'Service date', type: 'date', required: true },
      {
        key: 'truckId',
        label: 'Truck',
        type: 'select',
        options: row?.truck ? [{ value: row.truck.id, label: row.truck.unitNumber }] : [],
        loadOptions: (search) =>
          this.trucks
            .list({ search, pageSize: 100 })
            .pipe(map((p) => p.data.map((r) => ({ value: r.id, label: r.unitNumber })))),
      },
      {
        key: 'trailerId',
        label: 'Trailer',
        type: 'select',
        options: row?.trailer ? [{ value: row.trailer.id, label: row.trailer.unitNumber }] : [],
        loadOptions: (search) =>
          this.trailers
            .list({ search, pageSize: 100 })
            .pipe(map((p) => p.data.map((r) => ({ value: r.id, label: r.unitNumber })))),
      },
      {
        key: 'vendorId',
        label: 'Service provider',
        type: 'select',
        options: this.record()?.vendor
          ? [{ value: this.record()!.vendor!.id, label: this.record()!.vendor!.name }]
          : [],
        loadOptions: (search) =>
          this.vendors
            .list({ search, purpose: 'available', pageSize: 100 })
            .pipe(map((p) => p.data.map((r) => ({ value: r.id, label: r.name })))),
      },
      { key: 'odometer', label: 'Odometer', type: 'number', min: 0 },
      { key: 'description', label: 'Work notes', type: 'textarea' },
    ];
  }
  async load() {
    this.loading.set(true);
    this.loadError.set('');
    const company = this.auth.company()?.id;
    try {
      const categories = await firstValueFrom(
        this.categories
          .list({ purpose: 'available', pageSize: 100 })
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
      this.defaultCategory = categories.data.find((c) => c.systemKey === 'MAINTENANCE')?.id ?? '';
      if (this.editing) {
        const row = await firstValueFrom(
          this.service.get(this.a.context).pipe(takeUntilDestroyed(this.destroyRef)),
        );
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
        if (this.a.values['addExpense']) {
          this.addExpense();
          this.wizard.step.set(1);
        }
      } else if (this.a.values['scheduleId']) {
        const schedule = await firstValueFrom(
          this.service
            .getSchedule(String(this.a.values['scheduleId']))
            .pipe(takeUntilDestroyed(this.destroyRef)),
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
      } else if (this.a.values['sourceInboxId']) {
        this.addExpense();
        this.charges.at(0).patchValue({ amount: Number(this.a.values['amount'] ?? 0) });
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
  save() {
    if (this.loading() || this.loadError()) return;
    return this.wizard.submit(async () => {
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
        await firstValueFrom(
          this.service
            .update(this.a.context, { ...values, expenses })
            .pipe(takeUntilDestroyed(this.destroyRef)),
        );
      } else {
        await firstValueFrom(
          this.service
            .create({
              ...values,
              scheduleId: this.schedule()?.id,
              sourceInboxId: this.a.values['sourceInboxId']
                ? String(this.a.values['sourceInboxId'])
                : undefined,
              expenses: this.charges.controls.map(expenseChargeInput),
            })
            .pipe(takeUntilDestroyed(this.destroyRef)),
        );
      }
    }, 'Maintenance saved.');
  }
}
