import { Component, inject, DestroyRef, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Validators, FormBuilder } from '@angular/forms';
import { firstValueFrom, Subscription, take, finalize, throwIfEmpty } from 'rxjs';

import { ActionsService } from '../../../core/services/actions.service';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { injectDialogFormContext } from '../../../shared/forms/dialog-form-context';
import {
  compact,
  decimalString,
  isoDate,
  calendarDate,
  numberOrNull,
} from '../../../shared/forms/input-values';
import { trucksFormSections } from '../trucks.form-fields';
import { CreateTruckInput } from '../trucks.models';
import { TrucksService } from '../trucks.service';

@Component({
  providers: [FormWorkflow],
  selector: 'app-truck-form',
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-editor.html',
})
export class TruckForm {
  readonly actions = inject(ActionsService);
  readonly dialog = injectDialogFormContext();
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly form = this.fb.group({
    unitNumber: ['', Validators.required],
    vin: [''],
    year: this.fb.control<number | null>(null, [
      Validators.min(1900),
      Validators.max(2200),
      Validators.pattern(/^\d{4}$/),
    ]),
    make: [''],
    model: [''],
    plate: [''],
    state: [''],
    status: this.fb.control<NonNullable<CreateTruckInput['status']> | ''>('', Validators.required),
    currentOdometer: this.fb.control<number | null>(null, Validators.min(0)),
    registrationExpiration: this.fb.control<Date | null>(null),
    inspectionExpiration: this.fb.control<Date | null>(null),
    insuranceExpiration: this.fb.control<Date | null>(null),
  });
  readonly sections = trucksFormSections();
  readonly wizard = inject(FormWorkflow);
  readonly saveLabel = 'Save';
  readonly editing = !!this.dialog.context;
  readonly initializing = signal(false);
  readonly initializationError = signal('');
  private loadSubscription?: Subscription;

  private readonly service = inject(TrucksService);

  save() {
    if (this.initializing() || this.initializationError()) return;
    return this.wizard.submit(async () => {
      const value = this.form.getRawValue();
      console.log(value);

      const truck: CreateTruckInput = compact({
        unitNumber: value.unitNumber,
        model: value.model,
        make: value.make,
        year: value.year ?? undefined,
        vin: value.vin,
        plate: value.plate,
        state: value.state,
        currentOdometer: decimalString(value.currentOdometer ?? undefined),
        status: value.status || 'AVAILABLE',
        registrationExpiration: isoDate(value.registrationExpiration) ?? null,
        inspectionExpiration: isoDate(value.inspectionExpiration) ?? null,
        insuranceExpiration: isoDate(value.insuranceExpiration) ?? null,
      });
      if (this.editing) {
        if (!this.dialog.context) throw Error('Choose a truck to edit.');
        await firstValueFrom(
          this.service
            .saveTruck(this.dialog.context, truck)
            .pipe(takeUntilDestroyed(this.destroyRef)),
        );
        return;
      }
      await firstValueFrom(this.service.addTruck(truck).pipe(takeUntilDestroyed(this.destroyRef)));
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
            unitNumber: record.unitNumber ?? '',
            vin: record.vin ?? '',
            year: record.year,
            make: record.make ?? '',
            model: record.model ?? '',
            plate: record.plate ?? '',
            state: record.state ?? '',
            status: record.status ?? '',
            currentOdometer: numberOrNull(record.currentOdometer),
            registrationExpiration: calendarDate(record.registrationExpiration),
            inspectionExpiration: calendarDate(record.inspectionExpiration),
            insuranceExpiration: calendarDate(record.insuranceExpiration),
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
