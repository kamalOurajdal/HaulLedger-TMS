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
import { CreateTripInput } from '../trips.models';
import { TripsService } from '../trips.service';

@Component({
  providers: [FormWorkflow],
  selector: 'app-trip-form',
  imports: [FormFields, FormShell],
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
  });

  readonly sections = tripFormSections();
  readonly wizard = inject(FormWorkflow);
  readonly editing = this.dialogData.mode === FormMode.Edit;
  /** When set, the form saves through this callback instead of the trips API. */
  readonly persist = input<((input: CreateTripInput) => Promise<unknown>) | undefined>();
  readonly saveLabel = input<string | undefined>();
  readonly successMessage = input<string | undefined>();
  readonly initializing = signal(false);
  readonly initializationError = signal('');

  private readonly data = inject(TripsService);

  save() {
    if (this.initializing() || this.initializationError()) return;
    const persist = this.persist();
    return this.wizard.submit(
      async () => {
        const value = this.form.getRawValue();
        const input: CreateTripInput = {
          ...value,
          trailerId: value.trailerId || undefined,
          startDate: iso(value.startDate),
        };
        if (persist) {
          await persist(input);
          return;
        }
        await firstValueFrom(
          (this.editing ? this.data.update(this.recordId, input) : this.data.create(input)).pipe(
            takeUntilDestroyed(this.destroyRef),
          ),
        );
      },
      this.successMessage() || (this.editing ? 'Trip saved.' : 'Trip created.'),
    );
  }

  constructor() {
    this.wizard.init(this.form, this.sections);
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
          this.form.patchValue({
            truckId: record.truckId ?? '',
            driverId: record.driverId ?? '',
            trailerId: record.trailerId ?? '',
            startDate: dateTime(record.startDate),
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
