import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { debounceTime, map, skip, startWith, switchMap, takeUntil, tap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { locationLabel } from '../../../domain/utils/route';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { SHARED, StatusBadge } from '../../../shared/components/ui';
import { ActionForm } from '../../../shared/forms/action-form';
import { FormFields, FormSection } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { isoDate } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { recordLabel } from '../../../shared/utils/record-label';
import { requestState } from '../../../shared/utils/request-state';
import { Driver } from '../../drivers/drivers.models';
import { DriversService } from '../../drivers/drivers.service';
import { Trailer } from '../../trailers/trailers.models';
import { TrailersService } from '../../trailers/trailers.service';
import { Trip } from '../../trips/trips.models';
import { TripsService } from '../../trips/trips.service';
import { Truck } from '../../trucks/trucks.models';
import { TrucksService } from '../../trucks/trucks.service';
import { loadView } from '../load-presentation';
import { Load } from '../loads.models';
import { LoadsService } from '../loads.service';

@Component({
  selector: 'app-dispatch-load',
  imports: [
    LoadingSkeleton,
    ErrorState,
    ...SHARED,
    CommonModule,
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    FormFields,
    FormShell,
    StatusBadge,
  ],
  templateUrl: './dispatch-load.html',
})
export class DispatchLoad extends ActionForm {
  readonly recordLabel = recordLabel;
  data = inject(LoadsService);
  readonly editRecord = !!this.actions.context
    ? toSignal(requestState(this.data.get(this.actions.context)))
    : undefined;
  readonly initializing = computed(() => this.editRecord?.()?.loading ?? false);
  readonly initializationError = computed(() => this.editRecord?.()?.error ?? '');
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
  readonly readLoads = computed<Load[]>(() =>
    this.editRecord?.()?.value ? [this.editRecord?.()?.value as Load] : [],
  );
  private readonly trailersService = inject(TrailersService);
  readonly trailersOptionRows = signal<Trailer[]>([]);
  readonly readTrailers = computed<Trailer[]>(() => this.trailersOptionRows());
  private readonly tripsService = inject(TripsService);
  readonly tripsOptionRows = signal<Trip[]>([]);
  readonly readTrips = computed<Trip[]>(() => this.tripChoices?.()?.value?.data ?? []);
  private readonly trucksService = inject(TrucksService);
  readonly trucksOptionRows = signal<Truck[]>([]);
  readonly readTrucks = computed<Truck[]>(() => this.trucksOptionRows());
  readGetActiveTripForDriver(id: string) {
    return this.readDrivers().find((d) => d.id === id)?.currentTrip;
  }
  readIsDriverAvailable(id: string) {
    return (
      this.readDrivers().find((d) => d.id === id)?.status === 'ACTIVE' &&
      !this.readGetActiveTripForDriver(id)
    );
  }
  readLoadView(load: Load) {
    return loadView(load);
  }
  readLocationLabel = locationLabel;
  readTripLoads(id: string) {
    return (
      this.readTrips()
        .find((t) => t.id === id)
        ?.tripLoad_trip?.filter((l) => l.status !== 'REMOVED')
        .flatMap((l) => (l.load ? [l.load] : [])) ?? []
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

  fb = inject(FormBuilder).nonNullable;
  load =
    this.editRecord?.()?.value?.id === this.actions.context
      ? this.editRecord?.()?.value!
      : this.readLoads().find((l) => l.id === this.actions.context);
  view = this.load ? this.readLoadView(this.load) : undefined;
  mode: 'existing' | 'new' = this.load ? 'existing' : 'new';
  search = new FormControl('', { nonNullable: true });
  readonly tripChoices = toSignal(
    this.search.valueChanges.pipe(
      startWith(''),
      debounceTime(350),
      switchMap((search) =>
        requestState(this.tripsService.list({ search, purpose: 'available', pageSize: 100 })),
      ),
    ),
  );
  selectedTripId = '';
  error = '';
  saving = false;
  form = this.fb.group({
    truckId: ['', Validators.required],
    driverId: ['', Validators.required],
    trailerId: [''],
    startDate: this.fb.control<Date | null>(null),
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
          type: FieldType.Select,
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
          type: FieldType.Select,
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
          type: FieldType.Select,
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
        { key: 'startDate', label: 'Planned start date', type: FieldType.Datetime },
        { key: 'notes', label: 'Notes', type: FieldType.Textarea },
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
  trips() {
    const q = this.search.value.toLowerCase();
    return this.readTrips().filter(
      (t) =>
        ['PLANNED', 'DISPATCHED'].includes(t.status) &&
        [t.tripNumber, this.recordLabel(t.truck), this.recordLabel(t.driver)]
          .join(' ')
          .toLowerCase()
          .includes(q),
    );
  }
  protected override get successMessage(): string {
    return this.load ? 'Trip created and load dispatched.' : 'Trip created.';
  }

  protected override async saveRecord() {
    const v = this.form.getRawValue(),
      input = {
        ...v,
        trailerId: v.trailerId || undefined,
        startDate: isoDate(v.startDate),
      };
    this.load
      ? await this.execute(this.data.createTripAndDispatch(this.load.id, input))
      : await this.execute(this.tripsService.createTrip(input));
  }

  async dispatch() {
    if (this.mode === 'new') return this.save();
    if (this.saving) return;
    this.saving = true;
    this.error = '';
    try {
      if (!this.load || !this.selectedTripId) throw Error('Select a trip.');
      await this.execute(this.data.dispatchToTrip(this.load.id, this.selectedTripId));
      this.actions.finish(
        `Load ${this.load.loadNumber} dispatched to Trip ${this.selectedTripId}.`,
      );
    } catch (e) {
      this.error = (e as Error).message;
    } finally {
      this.saving = false;
    }
  }
  private readonly hydrate = effect(() => {
    const record = this.editRecord?.()?.value;
    if (record) {
      this.load = record;
      this.view = this.readLoadView(record);
      this.mode = 'existing';
    }
  });
}
