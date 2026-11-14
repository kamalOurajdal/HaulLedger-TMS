import { CommonModule } from '@angular/common';
import { Component, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { decimalString, isoDate } from '../../../shared/forms/input-values';
import type { MaintenanceIntervalUnit } from '../maintenance.models';

export function scheduleForm(requireDue = false) {
  return new FormGroup(
    {
      nextDueMiles: new FormControl<number | null>(null, Validators.min(0)),
      nextDueDate: new FormControl<Date | null>(null),
      intervalMiles: new FormControl<number | null>(null, [
        Validators.min(1),
        Validators.max(1000000),
        Validators.pattern(/^\d+$/),
      ]),
      intervalValue: new FormControl<number | null>(null, [
        Validators.min(1),
        Validators.pattern(/^\d+$/),
      ]),
      intervalUnit: new FormControl<MaintenanceIntervalUnit>('MONTHS', { nonNullable: true }),
    },
    {
      validators: (group) => {
        const v = group.getRawValue();
        const due = v.nextDueMiles != null || v.nextDueDate != null;
        if (!due && (requireDue || (!v.intervalMiles && !v.intervalValue)))
          return { missingDue: true };
        if (
          v.intervalValue != null &&
          v.intervalValue >
            { DAYS: 3650, MONTHS: 120, YEARS: 10 }[v.intervalUnit as MaintenanceIntervalUnit]
        )
          return { intervalLimit: true };
        return null;
      },
    },
  );
}
export type ScheduleForm = ReturnType<typeof scheduleForm>;
export function scheduleInput(form: ScheduleForm) {
  const v = form.getRawValue();
  return {
    nextDueMiles: decimalString(v.nextDueMiles),
    nextDueDate: isoDate(v.nextDueDate),
    intervalMiles: v.intervalMiles,
    intervalValue: v.intervalValue,
    intervalUnit: v.intervalUnit,
  };
}
export function repeatLabel(value: {
  intervalMiles?: number | null;
  intervalValue?: number | null;
  intervalUnit?: MaintenanceIntervalUnit;
}) {
  const parts = [];
  if (value.intervalMiles) parts.push(`${value.intervalMiles.toLocaleString()} miles`);
  if (value.intervalValue) {
    const unit = (value.intervalUnit ?? 'DAYS').toLowerCase();
    parts.push(`${value.intervalValue} ${value.intervalValue === 1 ? unit.slice(0, -1) : unit}`);
  }
  return parts.length ? `Every ${parts.join(' or ')}` : 'One-time reminder';
}

@Component({
  selector: 'app-schedule-fields',
  imports: [CommonModule, ReactiveFormsModule, DatePickerModule, InputNumberModule, SelectModule],
  templateUrl: './schedule-fields.html',
})
export class ScheduleFields {
  readonly form = input.required<ScheduleForm>();
  readonly completedService = input(false);
  readonly units = [
    { label: 'Days', value: 'DAYS' },
    { label: 'Months', value: 'MONTHS' },
    { label: 'Years', value: 'YEARS' },
  ];
  readonly repeatLabel = repeatLabel;
  maxInterval() {
    return { DAYS: 3650, MONTHS: 120, YEARS: 10 }[this.form().controls.intervalUnit.value];
  }
}
