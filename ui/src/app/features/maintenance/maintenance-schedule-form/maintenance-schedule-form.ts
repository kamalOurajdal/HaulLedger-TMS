import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { finalize, firstValueFrom, map, Subscription, take, throwIfEmpty } from 'rxjs';

import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { FormMode, injectFormDialogData } from '../../../shared/forms/form-dialog-data';
import { FormField, FormFields, FormSection } from '../../../shared/forms/form-fields';
import { recordOption, recordOptionsPage } from '../../../shared/forms/form-schema';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { calendarDate, compact, numberOrNull } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { TrailersService } from '../../trailers/trailers.service';
import { TrucksService } from '../../trucks/trucks.service';
import { MaintenanceSchedule } from '../maintenance.models';
import { MaintenanceService } from '../maintenance.service';
import {
  repeatLabel,
  ScheduleFields,
  scheduleForm,
  scheduleInput,
} from '../schedule-fields/schedule-fields';

@Component({
  providers: [FormWorkflow],
  selector: 'app-maintenance-schedule-form',
  imports: [CommonModule, ButtonModule, FormFields, FormShell, ScheduleFields],
  templateUrl: './maintenance-schedule-form.html',
})
export class MaintenanceScheduleForm {
  readonly actions = inject(ActionsService);
  readonly dialogData = injectFormDialogData<
    ReturnType<MaintenanceScheduleForm['form']['getRawValue']> & {}
  >();
  readonly recordId = this.dialogData.recordId ?? '';
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthStore);
  private readonly service = inject(MaintenanceService);
  private readonly trucks = inject(TrucksService);
  private readonly trailers = inject(TrailersService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly editing = this.dialogData.mode === FormMode.Edit;
  private loadSubscription?: Subscription;
  readonly loading = signal(false);
  readonly error = signal('');
  readonly record = signal<MaintenanceSchedule | undefined>(undefined);
  readonly planning = scheduleForm(true);
  readonly repeatLabel = repeatLabel;
  readonly form = this.fb.group(
    {
      serviceType: ['', [Validators.required, Validators.maxLength(100)]],
      truckId: [''],
      trailerId: [''],
      planning: this.planning,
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
      label: 'Schedule details',
      fields: [],
      extraControls: ['serviceType', 'truckId', 'trailerId', 'planning'],
    },
  ];
  readonly wizard = inject(FormWorkflow);
  constructor() {
    this.wizard.init(this.form, this.sections);
    if (this.dialogData.mode === FormMode.Create && this.dialogData.values) {
      this.form.patchValue(this.dialogData.values, { emitEvent: false });
    }
    this.sections[0].fields = this.fields();
    if (this.dialogData.mode !== FormMode.Create) this.load();
  }
  fields(): FormField[] {
    const row = this.record();
    return [
      {
        key: 'serviceType',
        label: 'Service to schedule',
        required: true,
        hint: 'For example, oil change or annual inspection.',
      },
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
    ];
  }
  load(): void {
    if (!this.recordId) {
      this.error.set('Choose a record to edit or duplicate.');
      return;
    }
    if (this.form.dirty) return;
    this.loadSubscription?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    const companyId = this.auth.company()?.id;
    this.loadSubscription = this.service
      .getSchedule(this.recordId)
      .pipe(
        take(1),
        throwIfEmpty(() => new Error('The maintenance schedule was not found.')),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (record) => {
          if (companyId !== this.auth.company()?.id) {
            this.error.set('The company changed. Reopen this form.');
            return;
          }
          if (!record) {
            this.error.set('The maintenance schedule was not found.');
            return;
          }
          if (this.form.dirty) {
            this.error.set(
              'The schedule could not be applied because the form has unsaved changes. Reopen it to try again.',
            );
            return;
          }
          this.record.set(record);
          this.form.patchValue({
            serviceType: record.serviceType,
            truckId: record.truckId ?? '',
            trailerId: record.trailerId ?? '',
          });
          this.planning.patchValue({
            nextDueMiles: numberOrNull(record.nextDueMileage),
            nextDueDate: calendarDate(record.nextDueDate),
            intervalMiles: numberOrNull(record.intervalMiles),
            intervalValue: numberOrNull(record.intervalValue),
            intervalUnit: record.intervalUnit ?? 'DAYS',
          });
          this.sections[0].fields = this.fields();
          this.form.markAsPristine();
          this.form.markAsUntouched();
        },
        error: (error: unknown) =>
          this.error.set(error instanceof Error ? error.message : 'Unable to load the schedule.'),
      });
  }
  save() {
    if (this.loading() || this.error()) return;
    return this.wizard.submit(async () => {
      const v = this.form.getRawValue(),
        p = scheduleInput(this.planning);
      const input = compact({
        serviceType: v.serviceType.trim(),
        truckId: v.truckId || (this.editing ? null : undefined),
        trailerId: v.trailerId || (this.editing ? null : undefined),
        nextDueMileage: p.nextDueMiles ?? (this.editing ? null : undefined),
        nextDueDate: p.nextDueDate ?? (this.editing ? null : undefined),
        intervalMiles: p.intervalMiles ?? (this.editing ? null : undefined),
        intervalValue: p.intervalValue ?? (this.editing ? null : undefined),
        intervalUnit: p.intervalUnit,
        status: 'ACTIVE' as const,
      });
      await firstValueFrom(
        (this.editing
          ? this.service.updateSchedule(this.recordId, input)
          : this.service.createSchedule(input)
        ).pipe(takeUntilDestroyed(this.destroyRef)),
      );
    }, 'Maintenance schedule saved.');
  }
}
