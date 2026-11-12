import { Component, inject, DestroyRef, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Validators, FormBuilder } from '@angular/forms';
import { firstValueFrom, Subscription, take, finalize, throwIfEmpty } from 'rxjs';

import { ActionsService } from '../../../core/services/actions.service';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { FormMode, injectFormDialogData } from '../../../shared/forms/form-dialog-data';
import { compact, isoDate, calendarDate, numberOrNull } from '../../../shared/forms/input-values';
import { trailersFormSections } from '../trailers.form-fields';
import { CreateTrailerInput, TrailerStatus } from '../trailers.models';
import { TrailersService } from '../trailers.service';

@Component({
  providers: [FormWorkflow],
  selector: 'app-trailer-form',
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-editor.html',
})
export class TrailerForm {
  readonly actions = inject(ActionsService);
  readonly dialogData = injectFormDialogData<ReturnType<TrailerForm['form']['getRawValue']>>();
  readonly recordId = this.dialogData.recordId ?? '';
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly form = this.fb.group({
    unitNumber: ['', Validators.required],
    type: this.fb.control<NonNullable<CreateTrailerInput['type']> | ''>('', Validators.required),
    vin: [''],
    year: this.fb.control<number | null>(null, [Validators.min(0), Validators.pattern(/^\d{4}$/)]),
    make: [''],
    model: [''],
    plate: [''],
    status: this.fb.control<TrailerStatus | ''>(''),
    registrationExpiration: this.fb.control<Date | null>(null),
    inspectionExpiration: this.fb.control<Date | null>(null),
  });
  readonly sections = trailersFormSections();
  readonly wizard = inject(FormWorkflow);
  readonly saveLabel = 'Save';
  readonly editing = this.dialogData.mode === FormMode.Edit;
  readonly initializing = signal(false);
  readonly initializationError = signal('');
  private loadSubscription?: Subscription;

  private readonly service = inject(TrailersService);

  save() {
    if (this.initializing() || this.initializationError()) return;
    return this.wizard.submit(async () => {
      const value = this.form.getRawValue();
      const trailer: CreateTrailerInput = compact({
        unitNumber: value.unitNumber,
        type: value.type || undefined,
        vin: value.vin,
        year: value.year ?? undefined,
        make: value.make,
        model: value.model,
        plate: value.plate,
        status: value.status || TrailerStatus.AVAILABLE,
        registrationExpiration: isoDate(value.registrationExpiration) ?? null,
        inspectionExpiration: isoDate(value.inspectionExpiration) ?? null,
      });
      if (this.editing) {
        await firstValueFrom(
          this.service
            .saveTrailer(this.recordId, trailer)
            .pipe(takeUntilDestroyed(this.destroyRef)),
        );
        return;
      }
      await firstValueFrom(
        this.service.addTrailer(trailer).pipe(takeUntilDestroyed(this.destroyRef)),
      );
    }, 'Record saved.');
  }

  constructor() {
    this.wizard.init(this.form, this.sections);
    if (this.dialogData.mode !== FormMode.Create) this.load();
    else if (this.dialogData.values) this.form.patchValue(this.dialogData.values);
  }

  load(): void {
    if (!this.recordId) {
      this.initializationError.set('Choose a record to edit or duplicate.');
      return;
    }
    if (this.form.dirty) return;
    this.loadSubscription?.unsubscribe();
    this.initializing.set(true);
    this.initializationError.set('');
    this.loadSubscription = this.service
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
          this.form.reset({
            unitNumber: record.unitNumber ?? '',
            type: record.type ?? '',
            vin: record.vin ?? '',
            year: numberOrNull(record.year),
            make: record.make ?? '',
            model: record.model ?? '',
            plate: record.plate ?? '',
            status: record.status ?? '',
            registrationExpiration: calendarDate(record.registrationExpiration),
            inspectionExpiration: calendarDate(record.inspectionExpiration),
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
