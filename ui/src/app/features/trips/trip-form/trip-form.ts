import { recordOption, recordOptionsPage } from '../../../shared/forms/form-schema';
import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, map, skip, takeUntil } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { Page } from '../../../data-access/http/api-client';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { ActionForm } from '../../../shared/forms/action-form';
import { FormFields, FormSection } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { isoDate } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { recordLabel } from '../../../shared/utils/record-label';
import { requestState } from '../../../shared/utils/request-state';
import { DriversService } from '../../drivers/drivers.service';
import { TrailersService } from '../../trailers/trailers.service';
import { TrucksService } from '../../trucks/trucks.service';
import { canAssignTrip, canEditTrip } from '../trip-actions';
import { TripsService } from '../trips.service';

@Component({
  selector: 'app-trip-form',
  imports: [ErrorState, LoadingSkeleton, CommonModule, ReactiveFormsModule, FormFields, FormShell],
  templateUrl: './trip-form.html',
})
export class TripForm extends ActionForm {
  readonly data = inject(TripsService);
  private readonly auth = inject(AuthStore);
  private readonly drivers = inject(DriversService);
  private readonly trailers = inject(TrailersService);
  private readonly trucks = inject(TrucksService);
  private readonly companyChanges = toObservable(this.auth.company);
  readonly editing = this.actions.title() === 'Edit Trip';
  readonly editRecord = this.editing
    ? toSignal(requestState(this.data.get(this.actions.context)))
    : undefined;
  readonly initializing = computed(() => this.editRecord?.()?.loading ?? false);
  readonly initializationError = computed(() => this.editRecord?.()?.error ?? '');
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly form = this.fb.group({
    truckId: ['', Validators.required],
    driverId: ['', Validators.required],
    trailerId: [''],
    startDate: this.fb.control<Date | null>(null),
    notes: [''],
  });

  private choices<T extends { id: string }>(request: Observable<Page<T>>, current?: T | null) {
    return request.pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      map((page) => {
        // Availability excludes assets reserved by this trip. Keep the current choice.
        const rows =
          current && !page.data.some((row) => row.id === current.id)
            ? [current, ...page.data]
            : page.data;
        return recordOptionsPage({ ...page, data: rows });
      }),
    );
  }
  readonly sections: FormSection[] = [
    {
      label: 'Details',
      fields: [
        {
          key: 'truckId',
          label: 'Truck',
          type: FieldType.Select,
          required: true,
          loadOption: (value) => this.trucks.get(value).pipe(map(recordOption)),
          loadOptions: (search, page, pageSize) =>
            this.choices(
              this.trucks.list({ search, purpose: 'available', page, pageSize }),
              this.editRecord?.()?.value?.truck,
            ),
        },
        {
          key: 'driverId',
          label: 'Driver',
          type: FieldType.Select,
          required: true,
          loadOption: (value) => this.drivers.get(value).pipe(map(recordOption)),
          loadOptions: (search, page, pageSize) =>
            this.choices(
              this.drivers.list({ search, purpose: 'available', page, pageSize }),
              this.editRecord?.()?.value?.driver,
            ),
        },
        {
          key: 'trailerId',
          label: 'Trailer',
          type: FieldType.Select,
          loadOption: (value) => this.trailers.get(value).pipe(map(recordOption)),
          loadOptions: (search, page, pageSize) =>
            this.choices(
              this.trailers.list({ search, purpose: 'available', page, pageSize }),
              this.editRecord?.()?.value?.trailer,
            ),
        },
        { key: 'startDate', label: 'Planned start date', type: FieldType.Datetime },
        { key: 'notes', label: 'Notes', type: FieldType.Textarea },
      ],
    },
  ];
  private readonly hydrate = effect(() => {
    const trip = this.editRecord?.()?.value;
    if (!trip) return;
    this.form.patchValue({
      truckId: trip.truckId,
      driverId: trip.driverId,
      trailerId: trip.trailerId ?? '',
      startDate: trip.startDate ? new Date(trip.startDate) : null,
      notes: trip.notes ?? '',
    });
    for (const field of this.sections[0].fields) {
      const current =
        field.key === 'truckId'
          ? trip.truck
          : field.key === 'driverId'
            ? trip.driver
            : field.key === 'trailerId'
              ? trip.trailer
              : undefined;
      if (current) field.options = [{ value: current.id, label: recordLabel(current) }];
    }
    if (!canAssignTrip(trip)) {
      for (const key of ['truckId', 'driverId', 'trailerId', 'startDate'] as const)
        this.form.controls[key].disable();
    }
    this.form.markAsPristine();
  });
  protected override canSave(): boolean {
    return !(this.initializing() || this.initializationError());
  }

  protected override get successMessage(): string {
    return this.editing ? 'Trip saved.' : 'Trip created.';
  }

  protected override async saveRecord() {
    const v = this.form.getRawValue();
    const trip = this.editRecord?.()?.value;
    if (this.editing && (!trip || !canEditTrip(trip)))
      throw new Error('This trip can no longer be edited.');
    if (
      trip &&
      canAssignTrip(trip) &&
      ((trip.trailerId && !v.trailerId) || (trip.startDate && !v.startDate))
    )
      throw new Error(
        'Select a replacement trailer or planned start date. Clearing existing values is not supported.',
      );
    const input = {
      ...v,
      trailerId: v.trailerId || undefined,
      startDate: isoDate(v.startDate),
    };
    const request = trip
      ? this.data.update(trip.id, canAssignTrip(trip) ? input : { notes: v.notes })
      : this.data.createTrip(input);
    await this.execute(request);
  }
}
