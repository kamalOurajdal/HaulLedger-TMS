import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { firstValueFrom, map } from 'rxjs';
import { ActionsService } from '../../../core/services/actions.service';
import { AuthStore } from '../../../core/auth/auth-store';
import { FormFields, FormField, FormSection } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { calendarDate, compact } from '../../../shared/forms/input-values';
import { TrucksService } from '../../trucks/trucks.service';
import { TrailersService } from '../../trailers/trailers.service';
import { MaintenanceService } from '../maintenance.service';
import { MaintenanceSchedule } from '../maintenance.models';
import {
  ScheduleFields,
  scheduleForm,
  scheduleInput,
  repeatLabel,
} from '../schedule-fields/schedule-fields';

@Component({
  selector: 'app-maintenance-schedule-form',
  imports: [CommonModule, ButtonModule, FormFields, FormShell, ScheduleFields],
  templateUrl: './maintenance-schedule-form.html',
})
export class MaintenanceScheduleForm {
  readonly a = inject(ActionsService);
  private readonly service = inject(MaintenanceService);
  private readonly auth = inject(AuthStore);
  private readonly destroy = inject(DestroyRef);
  private readonly trucks = inject(TrucksService);
  private readonly trailers = inject(TrailersService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly editing = this.a.title().startsWith('Edit');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly record = signal<MaintenanceSchedule | undefined>(undefined);
  readonly planning = scheduleForm(true);
  readonly repeatLabel = repeatLabel;
  readonly form = this.fb.group(
    {
      serviceType: ['', [Validators.required, Validators.maxLength(100)]],
      truckId: [String(this.a.values['truckId'] ?? '')],
      trailerId: [String(this.a.values['trailerId'] ?? '')],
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
      controls: ['serviceType', 'truckId', 'trailerId', 'planning'],
    },
  ];
  readonly wizard = new FormWorkflow(this.form, this.sections, this.a);
  constructor() {
    this.sections[0].fields = this.fields();
    if (this.editing) void this.load();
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
    ];
  }
  async load() {
    this.loading.set(true);
    this.error.set('');
    const companyId = this.auth.company()?.id;
    try {
      const record = await firstValueFrom(
        this.service.getSchedule(this.a.context).pipe(takeUntilDestroyed(this.destroy)),
      );
      if (companyId !== this.auth.company()?.id) return;
      this.record.set(record);
      this.form.patchValue({
        serviceType: record.serviceType,
        truckId: record.truckId ?? '',
        trailerId: record.trailerId ?? '',
      });
      this.planning.patchValue({
        nextDueMiles: record.nextDueMileage == null ? null : Number(record.nextDueMileage),
        nextDueDate: calendarDate(record.nextDueDate),
        intervalMiles: record.intervalMiles ?? null,
        intervalValue: record.intervalValue ?? null,
        intervalUnit: record.intervalUnit ?? 'DAYS',
      });
      this.sections[0].fields = this.fields();
      this.form.markAsPristine();
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.loading.set(false);
    }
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
          ? this.service.updateSchedule(this.a.context, input)
          : this.service.createSchedule(input)
        ).pipe(takeUntilDestroyed(this.destroy)),
      );
    }, 'Maintenance schedule saved.');
  }
}
