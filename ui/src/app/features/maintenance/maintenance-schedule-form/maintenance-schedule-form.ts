import { recordOption } from '../../../shared/forms/form-schema';
import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { map } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionForm } from '../../../shared/forms/action-form';
import { FormField, FormFields, FormSection } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { calendarDate, compact } from '../../../shared/forms/input-values';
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
  selector: 'app-maintenance-schedule-form',
  imports: [CommonModule, ButtonModule, FormFields, FormShell, ScheduleFields],
  templateUrl: './maintenance-schedule-form.html',
})
export class MaintenanceScheduleForm extends ActionForm {
  private readonly service = inject(MaintenanceService);
  private readonly auth = inject(AuthStore);
  private readonly trucks = inject(TrucksService);
  private readonly trailers = inject(TrailersService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly editing = this.actions.title().startsWith('Edit');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly record = signal<MaintenanceSchedule | undefined>(undefined);
  readonly planning = scheduleForm(true);
  readonly repeatLabel = repeatLabel;
  readonly form = this.fb.group(
    {
      serviceType: ['', [Validators.required, Validators.maxLength(100)]],
      truckId: [String(this.actions.values['truckId'] ?? '')],
      trailerId: [String(this.actions.values['trailerId'] ?? '')],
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
  constructor() {
    super();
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
    ];
  }
  async load() {
    this.loading.set(true);
    this.error.set('');
    const companyId = this.auth.company()?.id;
    try {
      const record = await this.execute(this.service.getSchedule(this.actions.context));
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
  protected override canSave(): boolean {
    return !(this.loading() || this.error());
  }

  protected override get successMessage(): string {
    return 'Maintenance schedule saved.';
  }

  protected override async saveRecord() {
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
    await this.execute(
      this.editing
        ? this.service.updateSchedule(this.actions.context, input)
        : this.service.createSchedule(input),
    );
  }
}
