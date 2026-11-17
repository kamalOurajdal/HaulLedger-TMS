import { CommonModule } from '@angular/common';
import { FieldType } from '../../../shared/types/form-field';
import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { finalize, firstValueFrom, take, throwIfEmpty } from 'rxjs';

import { ActionsService } from '../../../core/services/actions.service';
import { FormMode, injectFormDialogData } from '../../../shared/forms/form-dialog-data';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { dateTime, iso } from '../../../shared/forms/input-values';
import { tripFormSections } from '../trips.form-fields';
import {
  CreateTripInput,
  UpdateTripInput,
  Trip,
  TripStatus,
  TripCorrectionPreview,
} from '../trips.models';
import { TripsService } from '../trips.service';

@Component({
  providers: [FormWorkflow],
  selector: 'app-trip-form',
  imports: [CommonModule, FormFields, FormShell],
  templateUrl: './trip-form.html',
})
export class TripForm {
  readonly actions = inject(ActionsService);
  readonly dialogData = injectFormDialogData<ReturnType<TripForm['form']['getRawValue']>>();
  readonly recordId = this.dialogData.recordId ?? '';
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly form = this.fb.group({
    truckId: ['', Validators.required],
    driverId: ['', Validators.required],
    trailerId: [''],
    startDate: this.fb.control<Date | null>(null),
    notes: [''],
    actualStartDate: this.fb.control<Date | null>(null),
    actualEndDate: this.fb.control<Date | null>(null),
    startOdometer: this.fb.control<number | null>(null),
    endOdometer: this.fb.control<number | null>(null),
    correctionReason: [''],
  });

  readonly sections = tripFormSections(
    () =>
      !!this.original &&
      [TripStatus.COMPLETED, TripStatus.CANCELLED].includes(this.original.status),
  );
  readonly wizard = inject(FormWorkflow);
  readonly editing = this.dialogData.mode === FormMode.Edit;
  /** When set, the form saves through this callback instead of the trips API. */
  readonly persist = input<((input: CreateTripInput) => Promise<unknown>) | undefined>();
  readonly saveLabel = input<string | undefined>();
  readonly successMessage = input<string | undefined>();
  readonly initializing = signal(false);
  readonly initializationError = signal('');

  private readonly data = inject(TripsService);

  readonly preview = signal<TripCorrectionPreview | null>(null);
  readonly previewing = signal(false);
  private original?: Trip;

  private correctionInput(): UpdateTripInput {
    const value = this.form.getRawValue();
    const old = this.original!;
    const result: UpdateTripInput = { expectedUpdatedAt: old.updatedAt };
    if (value.truckId !== old.truckId) result.truckId = value.truckId;
    if (value.driverId !== old.driverId) result.driverId = value.driverId;
    if (value.trailerId !== (old.trailerId ?? '')) {
      if (value.trailerId) result.trailerId = value.trailerId;
      else result.removeTrailer = true;
    }
    if (iso(value.startDate) !== iso(old.plannedStartDate)) result.startDate = iso(value.startDate);
    if (value.notes !== (old.notes ?? '')) result.notes = value.notes;
    if (
      iso(value.actualStartDate) !==
      iso(
        old.startedAt ??
          (old.startOdometer != null || old.status === TripStatus.COMPLETED
            ? old.startDate
            : undefined),
      )
    )
      result.actualStartDate = iso(value.actualStartDate);
    if (iso(value.actualEndDate) !== iso(old.endDate))
      result.actualEndDate = iso(value.actualEndDate);
    if (
      value.startOdometer != null &&
      (old.startOdometer == null || value.startOdometer !== Number(old.startOdometer))
    )
      result.startOdometer = String(value.startOdometer);
    if (
      value.endOdometer != null &&
      (old.endOdometer == null || value.endOdometer !== Number(old.endOdometer))
    )
      result.endOdometer = String(value.endOdometer);
    result.correctionReason = value.correctionReason.trim() || undefined;
    return result;
  }

  async save() {
    if (
      this.initializing() ||
      this.initializationError() ||
      this.previewing() ||
      this.wizard.saving
    )
      return;
    const persist = this.persist();
    const value = this.form.getRawValue();
    const create: CreateTripInput = {
      truckId: value.truckId,
      driverId: value.driverId,
      trailerId: value.trailerId || undefined,
      startDate: iso(value.startDate),
      notes: value.notes,
    };
    const input = this.editing && this.original ? this.correctionInput() : create;
    const consequential =
      this.editing &&
      Object.keys(input).some(
        (key) => !['expectedUpdatedAt', 'notes', 'correctionReason'].includes(key),
      );
    if (
      consequential &&
      this.original?.status === TripStatus.COMPLETED &&
      !value.correctionReason.trim()
    ) {
      this.wizard.error = 'Provide a correction reason for changes to a completed trip.';
      return;
    }
    if (consequential && !this.preview()) {
      this.form.markAllAsTouched();
      if (this.form.invalid) {
        this.wizard.error = 'Check the highlighted fields.';
        return;
      }
      this.previewing.set(true);
      this.wizard.error = '';
      try {
        const result = await firstValueFrom(
          this.data
            .previewCorrection(this.recordId, input)
            .pipe(takeUntilDestroyed(this.destroyRef)),
        );
        if (JSON.stringify(this.correctionInput()) !== JSON.stringify(input)) {
          this.wizard.error =
            'The form changed during the preview. Review the updated correction again.';
          return;
        }
        this.preview.set(result);
        this.wizard.go(this.sections.length);
      } catch (error) {
        this.wizard.error =
          error instanceof Error ? error.message : 'Unable to preview this correction.';
      } finally {
        this.previewing.set(false);
      }
      return;
    }
    return this.wizard.submit(
      async () => {
        if (persist) {
          await persist(create);
          return;
        }
        await firstValueFrom(
          (this.editing ? this.data.update(this.recordId, input) : this.data.create(create)).pipe(
            takeUntilDestroyed(this.destroyRef),
          ),
        );
      },
      this.successMessage() || (this.editing ? 'Trip saved.' : 'Trip created.'),
    );
  }

  constructor() {
    this.wizard.init(this.form, this.sections);
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.preview.set(null));
    if (this.dialogData.mode && this.dialogData.mode !== FormMode.Create) this.load();
    else if (this.dialogData.values) this.form.patchValue(this.dialogData.values);
  }

  load(): void {
    if (!this.recordId) {
      this.initializationError.set('Choose a record to edit or duplicate.');
      return;
    }
    if (this.form.dirty) return;
    this.initializing.set(true);
    this.initializationError.set('');
    this.data
      .get(this.recordId)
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
          this.original = record;
          if (
            this.editing &&
            (record.startedAt ||
              record.startOdometer != null ||
              record.status === TripStatus.COMPLETED) &&
            this.sections.length === 1
          ) {
            this.sections.push({
              label: 'Execution corrections',
              fields: [
                {
                  key: 'actualStartDate',
                  label: 'Actual start date',
                  type: FieldType.Datetime,
                  required: true,
                },
                ...(record.endDate
                  ? [
                      {
                        key: 'actualEndDate',
                        label: 'Actual end date',
                        type: FieldType.Datetime,
                        required: true,
                      },
                    ]
                  : []),
                {
                  key: 'startOdometer',
                  label: 'Start odometer',
                  type: FieldType.Number,
                  min: 0,
                  required: true,
                },
                ...(record.endDate
                  ? [
                      {
                        key: 'endOdometer',
                        label: 'End odometer',
                        type: FieldType.Number,
                        min: 0,
                        required: true,
                      },
                    ]
                  : []),
                {
                  key: 'correctionReason',
                  label: 'Correction reason',
                  type: FieldType.Textarea,
                  hint: 'Required for consequential changes to completed trips. Protected settlements and per diems must be corrected first.',
                },
              ],
            });
            this.form.controls.actualStartDate.addValidators(Validators.required);
            this.form.controls.startOdometer.addValidators(Validators.required);
            if (record.endDate) {
              this.form.controls.actualEndDate.addValidators(Validators.required);
              this.form.controls.endOdometer.addValidators(Validators.required);
            }
          }
          this.form.patchValue({
            truckId: record.truckId ?? '',
            driverId: record.driverId ?? '',
            trailerId: record.trailerId ?? '',
            startDate: dateTime(record.plannedStartDate),
            actualStartDate: dateTime(
              record.startedAt ??
                (record.startOdometer != null || record.status === TripStatus.COMPLETED
                  ? record.startDate
                  : undefined),
            ),
            actualEndDate: dateTime(record.endDate),
            startOdometer: record.startOdometer == null ? null : Number(record.startOdometer),
            endOdometer: record.endOdometer == null ? null : Number(record.endOdometer),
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
