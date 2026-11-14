import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TagModule } from 'primeng/tag';
import {
  debounceTime,
  finalize,
  firstValueFrom,
  startWith,
  Subscription,
  switchMap,
  take,
  throwIfEmpty,
} from 'rxjs';

import { ActionsService } from '../../../core/services/actions.service';
import { SHARED } from '../../../shared/components/ui';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { recordLabel } from '../../../shared/utils/record-label';
import { requestState } from '../../../shared/utils/request-state';
import { TripForm } from '../../trips/trip-form/trip-form';
import { CreateTripInput, Trip } from '../../trips/trips.models';
import { TripsService } from '../../trips/trips.service';
import { Load } from '../loads.models';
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
    SelectButtonModule,
    TagModule,
    TripForm,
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
  error = '';
  saving = false;
  load: Load | undefined;
  private loadSubscription?: Subscription;
  readonly tripChoices = toSignal(
    this.search.valueChanges.pipe(
      startWith(''),
      debounceTime(350),
      switchMap((search) =>
        requestState(this.tripsService.list({ search, scope: 'available', pageSize: 100 })),
      ),
    ),
  );
  readonly trips = computed<Trip[]>(() => this.tripChoices()?.value?.data ?? []);

  readTripLoads(id: string) {
    return (
      this.trips()
        .find((trip) => trip.id === id)
        ?.tripLoad_trip?.filter((link) => link.status !== 'REMOVED')
        .flatMap((link) => (link.load ? [link.load] : [])) ?? []
    );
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
      if (!this.load || !this.selectedTripId) throw new Error('Select a trip.');
      await firstValueFrom(
        this.data
          .dispatchToTrip(this.load.id, this.selectedTripId)
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
      this.actions.finish(`Load ${this.load.loadNumber} dispatched successfully.`);
      this.dialogRef?.close();
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Unable to dispatch the load.';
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
          this.mode = DispatchLoadMode.EXISTING;
        },
        error: (error: unknown) =>
          this.initializationError.set(
            error instanceof Error ? error.message : 'Unable to load the load.',
          ),
      });
  }
}
