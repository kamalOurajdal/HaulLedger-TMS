import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ActionsService } from '../../../core/services/actions.service';
import { FormFields, FormField } from '../../../shared/forms/form-fields';
import { isoDate, decimalString } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { SettlementsService } from '../settlements.service';

@Component({
  selector: 'app-period-earning-form',
  imports: [FormFields],
  template: `
    <section class="mt-5 rounded-lg border border-(--border) p-4">
      <h3 class="font-semibold mb-3">Record hourly or salary earnings</h3>
      <p class="text-sm text-(--muted) mb-4">
        Use approved hours for a work date, or a date within a completed salary period. The
        applicable historical rate is used. Each work date or salary period can be recorded once.
      </p>
      <app-form-fields [form]="form" [fields]="fields" prefix="earning-" />
      @if (error()) {
        <p role="alert" class="error-text mt-3">{{ error() }}</p>
      }
      <button
        type="button"
        class="p-button mt-4"
        [disabled]="saving() || !driverId()"
        (click)="save()"
      >
        {{ saving() ? 'Recording…' : 'Record earning' }}
      </button>
    </section>
  `,
})
export class PeriodEarningForm {
  driverId = input.required<string>();
  recorded = output<void>();
  readonly saving = signal(false);
  readonly error = signal('');
  private readonly destroyRef = inject(DestroyRef);
  private readonly data = inject(SettlementsService);
  private readonly actions = inject(ActionsService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly form = this.fb.group({
    kind: ['HOURLY', Validators.required],
    workDate: [new Date(), Validators.required],
    approvedHours: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(0.0001),
      Validators.max(24),
    ]),
  });
  private readonly baseFields: FormField[] = [
    {
      key: 'kind',
      label: 'Earning type',
      type: FieldType.Select,
      required: true,
      options: [
        { value: 'HOURLY', label: 'Approved hours' },
        { value: 'SALARY', label: 'Salary period' },
      ],
    },
    {
      key: 'workDate',
      label: 'Work date / date in salary period',
      type: FieldType.Date,
      required: true,
    },
  ];
  fields: FormField[] = [];
  constructor() {
    const refresh = () => {
      const hourly = this.form.controls.kind.value === 'HOURLY';
      if (hourly) this.form.controls.approvedHours.enable({ emitEvent: false });
      else this.form.controls.approvedHours.disable({ emitEvent: false });
      this.fields = [
        ...this.baseFields,
        ...(hourly
          ? [
              {
                key: 'approvedHours',
                label: 'Approved hours',
                type: FieldType.Number,
                required: true,
                min: 0,
                max: 24,
              },
            ]
          : []),
      ];
    };
    refresh();
    this.form.controls.kind.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(refresh);
  }
  async save() {
    if (this.saving() || !this.driverId()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.error.set('');
    this.saving.set(true);
    try {
      const v = this.form.getRawValue();
      await firstValueFrom(
        this.data
          .recordPeriodPay({
            driverId: this.driverId(),
            workDate: isoDate(v.workDate)!,
            ...(v.kind === 'HOURLY' ? { approvedHours: decimalString(v.approvedHours!, 4) } : {}),
          })
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
      this.actions.notify('Earning recorded using the historical pay terms.');
      this.recorded.emit();
    } catch (error) {
      if (!this.destroyRef.destroyed)
        this.error.set(error instanceof Error ? error.message : 'Unable to record earning.');
    } finally {
      this.saving.set(false);
    }
  }
}
