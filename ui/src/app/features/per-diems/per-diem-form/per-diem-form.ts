import { Component, inject, DestroyRef, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { firstValueFrom, Subscription, take, finalize, throwIfEmpty } from 'rxjs';

import { ActionsService } from '../../../core/services/actions.service';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { injectDialogFormContext } from '../../../shared/forms/dialog-form-context';
import { calendarDate, numberOrNull, isoDate } from '../../../shared/forms/input-values';
import { perDiemsFormSections } from '../per-diems.form-fields';
import { PerDiemsService } from '../per-diems.service';

@Component({
  providers: [FormWorkflow],
  selector: 'app-per-diem-form',
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-editor.html',
})
export class PerDiemForm {
  readonly actions = inject(ActionsService);
  readonly dialog = injectDialogFormContext();
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly form = this.fb.group({
    driverId: [String(this.dialog.values['driverId'] ?? ''), Validators.required],
    tripId: [String(this.dialog.values['tripId'] ?? '')],
    date: this.fb.control<Date | null>(
      calendarDate(String(this.dialog.values['date'] ?? '')),
      Validators.required,
    ),
    baseRate: this.fb.control<number | null>(Number(this.dialog.values['baseRate'] ?? 0), [
      Validators.required,
      Validators.min(0.01),
    ]),
    percentage: this.fb.control<number | null>(Number(this.dialog.values['percentage'] ?? 0), [
      Validators.required,
      Validators.min(0.01),
      Validators.max(100),
    ]),
    notes: [String(this.dialog.values['notes'] ?? '')],
  });
  readonly sections = perDiemsFormSections();
  readonly wizard = inject(FormWorkflow);
  readonly saveLabel = 'Save';
  readonly editing = !!this.dialog.context;
  readonly initializing = signal(false);
  readonly initializationError = signal('');
  private loadSubscription?: Subscription;

  private readonly service = inject(PerDiemsService);

  save() {
    if (this.initializing() || this.initializationError()) return;
    return this.wizard.submit(async () => {
      const value = this.form.getRawValue();
      const input = {
        driverId: value.driverId,
        tripId: value.tripId || undefined,
        date: isoDate(value.date)!.slice(0, 10),
        baseRate: String(value.baseRate ?? ''),
        percentage: String(value.percentage ?? ''),
        notes: value.notes,
      };
      await firstValueFrom(
        (this.editing
          ? this.service.edit(this.dialog.context, input)
          : this.service.create(input)
        ).pipe(takeUntilDestroyed(this.destroyRef)),
      );
    }, `${this.dialog.title} saved.`);
  }

  constructor() {
    this.wizard.init(this.form, this.sections);
    if (this.editing) this.load();
  }

  load(): void {
    if (this.form.dirty) return;
    this.loadSubscription?.unsubscribe();
    this.initializing.set(true);
    this.initializationError.set('');
    this.loadSubscription = this.service
      .get(this.dialog.context)
      .pipe(
        take(1),
        throwIfEmpty(() => new Error('The record was not found.')),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.initializing.set(false)),
      )
      .subscribe({
        next: (record) => {
          if (!record) {
            this.initializationError.set('The record was not found.');
            return;
          }
          if (this.form.dirty) {
            this.initializationError.set(
              'The record could not be applied because the form has unsaved changes. Reopen it to try again.',
            );
            return;
          }
          this.form.reset({
            driverId: record.driverId ?? '',
            tripId: record.tripId ?? '',
            date: calendarDate(record.date),
            baseRate: numberOrNull(record.baseRate),
            percentage: numberOrNull(record.percentage),
            notes: record.notes ?? '',
          });
        },
        error: (error: unknown) => {
          this.initializationError.set(
            error instanceof Error ? error.message : 'Unable to load the record.',
          );
        },
      });
  }
}
