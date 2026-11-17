import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { SkeletonModule } from 'primeng/skeleton';
import {
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  firstValueFrom,
  of,
  startWith,
  Subject,
  switchMap,
  tap,
} from 'rxjs';

import { ActionsService } from '../../../core/services/actions.service';
import { SHARED } from '../../../shared/components/ui';
import { requestState } from '../../../shared/utils/request-state';
import { commandFailure } from '../../../shared/utils/command-failure';
import { canAssignTrip } from '../../trips/trip-rules';
import { TripStatus } from '../../trips/trips.models';
import { TripsService } from '../../trips/trips.service';
import { loadView } from '../load-presentation';
import { Loadscope } from '../loads.models';
import { LoadsService } from '../loads.service';

@Component({
  selector: 'app-assign-load',
  imports: [
    ...SHARED,
    CommonModule,
    ReactiveFormsModule,
    ButtonModule,
    InputTextModule,
    MessageModule,
    PaginatorModule,
    SkeletonModule,
  ],
  templateUrl: './assign-load.html',
})
export class AssignLoadForm {
  readonly actions = inject(ActionsService);
  readonly dialogData = inject(DynamicDialogConfig<{ tripId: string }>, { optional: true })?.data;
  private readonly dialogRef = inject(DynamicDialogRef, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly loadsService = inject(LoadsService);
  private readonly tripsService = inject(TripsService);
  readonly search = new FormControl('', { nonNullable: true });
  readonly selected = signal<string[]>([]);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly paging = signal({ page: 1, pageSize: 20 });
  readonly total = signal(0);
  private readonly pages = new Subject<{ page: number; pageSize: number }>();
  private readonly attempt = signal(0);
  readonly tripState = toSignal(
    toObservable(this.attempt).pipe(
      switchMap(() => requestState(this.tripsService.get(this.dialogData?.tripId ?? ''))),
    ),
  );
  readonly completedTrip = computed(() => this.tripState()?.value?.status === TripStatus.COMPLETED);
  readonly assignable = computed(() => {
    const trip = this.tripState()?.value;
    return !!trip && !this.tripState()?.loading && canAssignTrip(trip);
  });
  readonly loadChoices = toSignal(
    combineLatest([
      this.search.valueChanges.pipe(startWith(''), debounceTime(350), distinctUntilChanged()),
      toObservable(this.tripState),
    ]).pipe(
      switchMap(([search, trip]) => {
        const first = { page: 1, pageSize: this.paging().pageSize };
        this.paging.set(first);
        return this.pages.pipe(
          startWith(first),
          switchMap((paging) => {
            this.paging.set(paging);
            return trip?.value
              ? requestState(
                  this.loadsService.list({
                    search,
                    scope:
                      trip.value.status === TripStatus.COMPLETED
                        ? Loadscope.HISTORICAL_ASSIGNABLE
                        : Loadscope.AVAILABLE,
                    page: paging.page,
                    pageSize: paging.pageSize,
                  }),
                ).pipe(
                  tap((state) => {
                    if (state.value?.meta) this.total.set(state.value.meta.total);
                  }),
                )
              : of(null);
          }),
        );
      }),
    ),
  );
  readonly loads = computed(() =>
    (this.loadChoices()?.value?.data ?? []).map((load) => loadView(load)),
  );
  readonly selectedCount = computed(() => this.selected().length);

  close() {
    this.dialogRef?.close();
  }

  retry() {
    this.attempt.update((value) => value + 1);
  }

  changePage(event: PaginatorState) {
    const next = {
      page: (event.page ?? 0) + 1,
      pageSize: event.rows ?? this.paging().pageSize,
    };
    if (next.page === this.paging().page && next.pageSize === this.paging().pageSize) return;
    this.pages.next(next);
  }

  toggle(id: string) {
    if (this.saving()) return;
    this.selected.update((ids) =>
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
    );
  }

  async save() {
    const tripId = this.dialogData?.tripId ?? '';
    const ids = this.selected();
    if (!tripId || !ids.length || this.saving() || !this.assignable()) return;
    this.saving.set(true);
    this.error.set('');
    const remaining = [...ids];
    try {
      for (const id of ids) {
        await firstValueFrom(
          this.loadsService.dispatchToTrip(id, tripId).pipe(takeUntilDestroyed(this.destroyRef)),
        );
        remaining.shift();
      }
      const count = ids.length;
      this.actions.finish(
        this.completedTrip()
          ? `${count} load(s) assigned and marked delivered. Trip remains completed.`
          : count === 1
            ? 'Load assigned.'
            : `${count} loads assigned.`,
      );
      this.dialogRef?.close();
    } catch (error) {
      this.selected.set(remaining);
      this.error.set(commandFailure(error).message);
      // Earlier successful requests must refresh affected records even if a later load fails.
      if (remaining.length !== ids.length) this.actions.saved.next();
      this.retry();
    } finally {
      this.saving.set(false);
    }
  }
}
