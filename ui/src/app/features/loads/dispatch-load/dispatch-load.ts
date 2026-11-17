import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TagModule } from 'primeng/tag';
import {
  debounceTime,
  combineLatest,
  distinctUntilChanged,
  finalize,
  firstValueFrom,
  startWith,
  Subject,
  Subscription,
  switchMap,
  take,
  tap,
  throwIfEmpty,
} from 'rxjs';

import { SkeletonModule } from 'primeng/skeleton';
import { ActionsService } from '../../../core/services/actions.service';
import { SHARED } from '../../../shared/components/ui';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { recordLabel } from '../../../shared/utils/record-label';
import { requestState } from '../../../shared/utils/request-state';
import { TripForm } from '../../trips/trip-form/trip-form';
import { CreateTripInput, Trip, Tripscope, TripStatus } from '../../trips/trips.models';
import { TripsService } from '../../trips/trips.service';
import { Load, LoadStatus } from '../loads.models';
import { commandFailure } from '../../../shared/utils/command-failure';
import { LoadsService } from '../loads.service';
import { DispatchLoadMode } from './dispatch-load.models';

@Component({
  providers: [FormWorkflow],
  selector: 'app-dispatch-load',
  imports: [
    ...SHARED,
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    ButtonModule,
    CardModule,
    FormShell,
    InputTextModule,
    MessageModule,
    PaginatorModule,
    SelectButtonModule,
    TagModule,
    TripForm,
    SkeletonModule,
  ],
  templateUrl: './dispatch-load.html',
})
export class DispatchLoad {
  readonly actions = inject(ActionsService);
  readonly wizard = inject(FormWorkflow);
  private readonly dialogRef = inject(DynamicDialogRef, { optional: true });
  private readonly dialogData = inject(DynamicDialogConfig<{ loadId: string }>, { optional: true })
    ?.data;
  private readonly destroyRef = inject(DestroyRef);
  private readonly tripsService = inject(TripsService);
  readonly data = inject(LoadsService);
  readonly recordLabel = recordLabel;
  readonly initializing = signal(false);
  readonly initializationError = signal('');
  readonly tripModes = [
    { label: 'Existing trip', value: DispatchLoadMode.EXISTING as const, icon: 'pi pi-link' },
    { label: 'New trip', value: DispatchLoadMode.NEW as const, icon: 'pi pi-plus' },
  ];
  readonly dispatchMode = DispatchLoadMode;
  mode: DispatchLoadMode = DispatchLoadMode.EXISTING;
  search = new FormControl<string>('', { nonNullable: true });
  selectedTripId = '';
  private chosenTrip?: Trip;
  readonly paging = signal({ page: 1, pageSize: 20 });
  readonly total = signal(0);
  private readonly pages = new Subject<{ page: number; pageSize: number }>();
  error = '';
  saving = false;
  load: Load | undefined;
  private loadSubscription?: Subscription;
  readonly deliveredOnly = signal(false);
  readonly tripChoices = toSignal(
    combineLatest([
      this.search.valueChanges.pipe(startWith(''), debounceTime(350), distinctUntilChanged()),
      toObservable(this.deliveredOnly),
    ]).pipe(
      switchMap(([search, deliveredOnly]) => {
        const first = { page: 1, pageSize: this.paging().pageSize };
        this.paging.set(first);
        this.selectedTripId = '';
        this.chosenTrip = undefined;
        return this.pages.pipe(
          startWith(first),
          switchMap((paging) => {
            this.paging.set(paging);
            return requestState(
              this.tripsService.list({
                search,
                ...(deliveredOnly
                  ? { status: TripStatus.COMPLETED }
                  : { scope: Tripscope.AVAILABLE }),
                page: paging.page,
                pageSize: paging.pageSize,
              }),
            ).pipe(
              tap((state) => {
                if (state.value?.meta) this.total.set(state.value.meta.total);
              }),
            );
          }),
        );
      }),
    ),
  );
  readonly trips = computed<Trip[]>(() => this.tripChoices()?.value?.data ?? []);
  selectTrip(trip: Trip) {
    if (this.saving) return;
    this.selectedTripId = trip.id;
    this.chosenTrip = trip;
  }
  selectedTrip() {
    return (
      this.trips().find((trip) => trip.id === this.selectedTripId) ??
      (this.chosenTrip?.id === this.selectedTripId ? this.chosenTrip : undefined)
    );
  }
  changePage(event: PaginatorState) {
    const next = {
      page: (event.page ?? 0) + 1,
      pageSize: event.rows ?? this.paging().pageSize,
    };
    if (next.page === this.paging().page && next.pageSize === this.paging().pageSize) return;
    this.pages.next(next);
  }
  selectedCompletedTrip() {
    return this.selectedTrip()?.status === TripStatus.COMPLETED;
  }

  readonly createAndDispatch = async (input: CreateTripInput) => {
    if (!this.load) throw new Error('The load was not found.');
    await firstValueFrom(
      this.data
        .createTripAndDispatch(this.load.id, input)
        .pipe(takeUntilDestroyed(this.destroyRef)),
    );
  };

  constructor() {
    if (this.dialogData?.loadId) this.loadRecord();
  }

  close() {
    this.dialogRef?.close();
  }

  async dispatch() {
    if (this.initializing() || this.initializationError() || this.saving) return;
    if (this.mode !== DispatchLoadMode.EXISTING) return;
    this.saving = true;
    this.error = '';
    try {
      const trip = this.selectedTrip();
      if (!this.load || !trip) throw new Error('Select a trip from the current search results.');
      await firstValueFrom(
        this.data.dispatchToTrip(this.load.id, trip.id).pipe(takeUntilDestroyed(this.destroyRef)),
      );
      this.actions.finish(
        trip.status === TripStatus.COMPLETED
          ? `Load ${this.load.loadNumber} assigned and marked delivered. Trip remains completed.`
          : `Load ${this.load.loadNumber} dispatched successfully.`,
      );
      this.dialogRef?.close();
    } catch (error) {
      this.error = commandFailure(error).message;
    } finally {
      this.saving = false;
    }
  }

  loadRecord(): void {
    this.loadSubscription?.unsubscribe();
    this.initializing.set(true);
    this.initializationError.set('');
    this.loadSubscription = this.data
      .get(this.dialogData?.loadId ?? '')
      .pipe(
        take(1),
        throwIfEmpty(() => new Error('The load was not found.')),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.initializing.set(false)),
      )
      .subscribe({
        next: (record) => {
          if (!record) {
            this.initializationError.set('The load was not found.');
            return;
          }
          this.load = record;
          this.deliveredOnly.set(record.status === LoadStatus.DELIVERED);
          this.mode = DispatchLoadMode.EXISTING;
        },
        error: (error: unknown) =>
          this.initializationError.set(
            error instanceof Error ? error.message : 'Unable to load the load.',
          ),
      });
  }
}
