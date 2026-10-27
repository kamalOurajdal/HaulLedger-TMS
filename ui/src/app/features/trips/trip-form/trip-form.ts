import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom, map, skip, takeUntil, tap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { FormFields, FormSection } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { decimalString, isoDate } from '../../../shared/forms/input-values';
import { recordLabel } from '../../../shared/utils/view-rows';
import { Driver } from '../../drivers/drivers.models';
import { DriversService } from '../../drivers/drivers.service';
import { Trailer } from '../../trailers/trailers.models';
import { TrailersService } from '../../trailers/trailers.service';
import { Truck } from '../../trucks/trucks.models';
import { TrucksService } from '../../trucks/trucks.service';
import { Trip } from '../trips.models';
import { TripsService } from '../trips.service';

@Component({
  selector: 'app-trip-form',
  imports: [CommonModule, ReactiveFormsModule, FormFields, FormShell],
  templateUrl: './trip-form.html',
})
export class TripForm {
  private readonly commandDestroy = inject(DestroyRef);
  private readonly dialogActions = inject(ActionsService);
  data = inject(TripsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  private readonly resetChoices = effect(() => {
    this.auth.company();
    this.driversOptionRows.set([]);
    this.trailersOptionRows.set([]);
    this.tripsOptionRows.set([]);
    this.trucksOptionRows.set([]);
  });
  private readonly driversService = inject(DriversService);
  readonly driversOptionRows = signal<Driver[]>([]);
  readonly readDrivers = computed<Driver[]>(() => this.driversOptionRows());
  private readonly trailersService = inject(TrailersService);
  readonly trailersOptionRows = signal<Trailer[]>([]);
  readonly readTrailers = computed<Trailer[]>(() => this.trailersOptionRows());
  private readonly tripsService = inject(TripsService);
  readonly tripsOptionRows = signal<Trip[]>([]);
  readonly readTrips = computed<Trip[]>(() => this.tripsOptionRows());
  private readonly trucksService = inject(TrucksService);
  readonly trucksOptionRows = signal<Truck[]>([]);
  readonly readTrucks = computed<Truck[]>(() => this.trucksOptionRows());
  readGetActiveTripForDriver(id: string) {
    return this.readDrivers()
      .find((d) => d.id === id)
      ?.trip_driver?.find((t) => ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'].includes(t.status));
  }
  readIsDriverAvailable(id: string) {
    return (
      this.readDrivers().find((d) => d.id === id)?.status === 'ACTIVE' &&
      !this.readGetActiveTripForDriver(id)
    );
  }
  readonly driversOptionsRequest = (search: string) =>
    this.driversService.list({ search, purpose: 'available', pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.driversOptionRows.set(page.data)),
    );
  readonly trailersOptionsRequest = (search: string) =>
    this.trailersService.list({ search, purpose: 'available', pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.trailersOptionRows.set(page.data)),
    );
  readonly tripsOptionsRequest = (search: string) =>
    this.tripsService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.tripsOptionRows.set(page.data)),
    );
  readonly trucksOptionsRequest = (search: string) =>
    this.trucksService.list({ search, purpose: 'available', pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.trucksOptionRows.set(page.data)),
    );

  actions = inject(ActionsService);
  fb = inject(FormBuilder).nonNullable;
  form = this.fb.group({
    truckId: ['', Validators.required],
    driverId: ['', Validators.required],
    trailerId: [''],
    startLocation: ['', [Validators.required, Validators.pattern(/^.+,\s*[A-Za-z]{2}$/)]],
    startDate: [new Date(), Validators.required],
    startOdometer: [0, Validators.min(0)],
    endLocation: [''],
    endDate: this.fb.control<Date | null>(null),
    notes: [''],
  });
  busy(kind: 'truckId' | 'driverId' | 'trailerId', id: string) {
    return this.readTrips().some(
      (t) => t[kind] === id && ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'].includes(t.status),
    );
  }
  sections: FormSection[] = [
    {
      label: 'Assignment',
      fields: [
        {
          key: 'truckId',
          label: 'Truck',
          type: 'select',
          required: true,
          options: this.readTrucks().map((t) => ({
            value: t.id,
            label: t.unitNumber,
            detail: `${t.model} · ${t.currentLocation} · ${this.busy('truckId', t.id) ? 'Assigned' : t.status}`,
            disabled: this.busy('truckId', t.id) || /maintenance/i.test(t.status),
          })),
        },
        {
          key: 'driverId',
          label: 'Driver',
          type: 'select',
          required: true,
          options: this.readDrivers().map((d) => ({
            value: d.id,
            label: d.firstName + ' ' + d.lastName,
            detail: `${d.engagementType || 'Company driver'} · ${this.readIsDriverAvailable(d.id) ? 'Available' : d.status === 'ACTIVE' ? 'Assigned' : d.status} · ${d.defaultPayRate || 0} ${d.defaultPayMethod || ''}`,
            disabled: !this.readIsDriverAvailable(d.id),
          })),
        },
        {
          key: 'trailerId',
          label: 'Trailer',
          type: 'select',
          options: this.readTrailers().map((t) => ({
            value: t.id,
            label: t.unitNumber,
            detail: `${t.type} · ${this.busy('trailerId', t.id) ? 'Assigned' : t.status}`,
            disabled: this.busy('trailerId', t.id) || /maintenance/i.test(t.status),
          })),
        },
      ],
    },
    {
      label: 'Trip Details',
      fields: [
        { key: 'startLocation', label: 'Start location (City, ST)', required: true },
        { key: 'startDate', label: 'Start date', type: 'date', required: true },
        { key: 'startOdometer', label: 'Start odometer', type: 'number', min: 0 },
        { key: 'endLocation', label: 'Expected end location (City, ST)' },
        { key: 'endDate', label: 'Expected end date', type: 'date' },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
  ];
  private readonly configureOptions = this.sections.forEach((section) =>
    section.fields.forEach((field) => {
      switch (field.key) {
        case 'driverId':
          field.loadOptions = (search) =>
            this.driversOptionsRequest(search).pipe(
              map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
            );
          break;
        case 'trailerId':
          field.loadOptions = (search) =>
            this.trailersOptionsRequest(search).pipe(
              map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
            );
          break;
        case 'tripId':
          field.loadOptions = (search) =>
            this.tripsOptionsRequest(search).pipe(
              map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
            );
          break;
        case 'truckId':
          field.loadOptions = (search) =>
            this.trucksOptionsRequest(search).pipe(
              map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
            );
          break;
      }
    }),
  );
  wizard = new FormWorkflow(this.form, this.sections, this.actions);
  constructor() {
    this.form.controls.truckId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((id) => {
        const t = this.readTrucks().find((t) => t.id === id);
        if (t)
          this.form.patchValue({
            startLocation: t.currentLocation ?? '',
            startOdometer: Number(t.odometer ?? 0),
          });
      });
  }
  save() {
    return this.wizard.submit(async () => {
      const v = this.form.getRawValue();
      await firstValueFrom(
        this.data
          .createTrip({
            ...v,
            trailerId: v.trailerId || undefined,
            startLocation: v.startLocation,
            endLocation: v.endLocation || undefined,
            endDate: isoDate(v.endDate),
            startDate: isoDate(v.startDate),
            startOdometer: decimalString(v.startOdometer),
          })
          .pipe(takeUntilDestroyed(this.commandDestroy)),
      );
    }, 'Trip created.');
  }
}
