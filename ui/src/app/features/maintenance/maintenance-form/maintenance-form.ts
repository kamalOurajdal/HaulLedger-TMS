import { CommonModule } from '@angular/common';
import { Component, inject, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { map, firstValueFrom, Subject, takeUntil } from 'rxjs';

import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { FormField, FormFields, FormSection } from '../../../shared/forms/form-fields';
import { recordOption, recordOptionsPage } from '../../../shared/forms/form-schema';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { FormMode, injectFormDialogData } from '../../../shared/forms/form-dialog-data';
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
  providers: [FormWorkflow],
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
  readonly actions = inject(ActionsService);
  readonly dialogData = injectFormDialogData<
    ReturnType<MaintenanceForm['form']['getRawValue']> & {
      scheduleId?: string;
      addExpense?: boolean;
      sourceInboxId?: string;
      amount?: number;
    }
  >();
  readonly recordId = this.dialogData.recordId ?? '';
  private readonly destroyRef = inject(DestroyRef);
  private readonly Maintenanceservice = inject(MaintenanceService);
  private readonly authStore = inject(AuthStore);
  private readonly trucks = inject(TrucksService);
  private readonly trailers = inject(TrailersService);
  private readonly vendors = inject(VendorsService);
  private readonly categories = inject(ExpenseCategoriesService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly editing = this.dialogData.mode === FormMode.Edit;
  private readonly reload = new Subject<void>();
  private loadVersion = 0;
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
      serviceType: ['', Validators.required],
      serviceDate: [new Date(), Validators.required],
      truckId: [''],
      trailerId: [''],
      vendorId: [''],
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
      extraControls: [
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
    { label: 'Expenses', fields: [], extraControls: ['expenses'] },
  ];
  readonly wizard = inject(FormWorkflow);
  constructor() {
    this.wizard.init(this.form, this.sections);
    if (this.dialogData.mode === FormMode.Create && this.dialogData.values) {
      this.form.patchValue(this.dialogData.values, { emitEvent: false });
    }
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
        loadOptions: (search, page, pageSize) =>
          this.trucks.list({ search, page, pageSize }).pipe(map(recordOptionsPage)),
      },
      {
        key: 'trailerId',
        label: 'Trailer',
        type: FieldType.Select,
        options: row?.trailer ? [{ value: row.trailer.id, label: row.trailer.unitNumber }] : [],
        loadOption: (value) => this.trailers.get(value).pipe(map(recordOption)),
        loadOptions: (search, page, pageSize) =>
          this.trailers.list({ search, page, pageSize }).pipe(map(recordOptionsPage)),
      },
      {
        key: 'vendorId',
        label: 'Service provider',
        type: FieldType.Select,
        options: this.record()?.vendor
          ? [{ value: this.record()!.vendor!.id, label: this.record()!.vendor!.name }]
          : [],
        loadOption: (value) => this.vendors.get(value).pipe(map(recordOption)),
        loadOptions: (search, page, pageSize) =>
          this.vendors
            .list({ search, purpose: 'available', page, pageSize })
            .pipe(map(recordOptionsPage)),
      },
      { key: 'odometer', label: 'Odometer', type: FieldType.Number, min: 0 },
      { key: 'description', label: 'Work notes', type: FieldType.Textarea },
    ];
  }
  async load() {
    if (this.dialogData.mode !== FormMode.Create && !this.recordId) {
      this.loadError.set('Choose a maintenance record to edit or duplicate.');
      return;
    }
    if (this.form.dirty) return;
    const version = ++this.loadVersion;
    this.reload.next();
    this.loading.set(true);
    this.loadError.set('');
    const company = this.authStore.company()?.id;
    try {
      const categories = await firstValueFrom(
        this.categories
          .list({ purpose: 'available', pageSize: 100 })
          .pipe(takeUntil(this.reload), takeUntilDestroyed(this.destroyRef)),
      );
      if (version !== this.loadVersion || this.destroyRef.destroyed) return;
      if (company !== this.authStore.company()?.id)
        throw new Error('The company changed. Reopen this form.');
      if (this.form.dirty)
        throw new Error('The form has unsaved changes. Reopen it to load the record.');
      this.defaultCategory = categories.data.find((c) => c.systemKey === 'MAINTENANCE')?.id ?? '';
      if (this.dialogData.mode !== FormMode.Create) {
        const row = await firstValueFrom(
          this.Maintenanceservice.get(this.recordId).pipe(
            takeUntil(this.reload),
            takeUntilDestroyed(this.destroyRef),
          ),
        );
        if (version !== this.loadVersion || this.destroyRef.destroyed) return;
        if (company !== this.authStore.company()?.id)
          throw new Error('The company changed. Reopen this form.');
        if (this.form.dirty)
          throw new Error('The form has unsaved changes. Reopen it to load the record.');
        if (!row) throw new Error('The maintenance record was not found.');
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
          this.charges.push(group);
        }
        this.sections[0].fields = this.fields();
        this.form.markAsPristine();
        if (this.dialogData.values?.addExpense) {
          this.addExpense();
          this.wizard.step.set(1);
        }
      } else if (this.dialogData.values?.scheduleId) {
        const schedule = await firstValueFrom(
          this.Maintenanceservice.getSchedule(String(this.dialogData.values?.scheduleId)).pipe(
            takeUntil(this.reload),
            takeUntilDestroyed(this.destroyRef),
          ),
        );
        if (version !== this.loadVersion || this.destroyRef.destroyed) return;
        if (company !== this.authStore.company()?.id)
          throw new Error('The company changed. Reopen this form.');
        if (this.form.dirty)
          throw new Error('The form has unsaved changes. Reopen it to load the record.');
        if (!schedule) throw new Error('The maintenance schedule was not found.');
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
      } else if (this.dialogData.values?.sourceInboxId) {
        this.addExpense();
        this.charges.at(0).patchValue({ amount: Number(this.dialogData.values?.amount ?? 0) });
      }
    } catch (error) {
      if (version === this.loadVersion && !this.destroyRef.destroyed)
        this.loadError.set(error instanceof Error ? error.message : 'Unable to load maintenance.');
    } finally {
      if (version === this.loadVersion) this.loading.set(false);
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
          this.Maintenanceservice.update(this.recordId, { ...values, expenses }).pipe(
            takeUntilDestroyed(this.destroyRef),
          ),
        );
      } else {
        await firstValueFrom(
          this.Maintenanceservice.create({
            ...values,
            scheduleId: this.schedule()?.id,
            sourceInboxId: this.dialogData.values?.sourceInboxId
              ? String(this.dialogData.values?.sourceInboxId)
              : undefined,
            expenses: this.charges.controls.map(expenseChargeInput),
          }).pipe(takeUntilDestroyed(this.destroyRef)),
        );
      }
    }, 'Maintenance saved.');
  }
}
