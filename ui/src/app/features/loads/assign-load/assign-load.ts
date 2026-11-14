import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DynamicDialogConfig, DynamicDialogRef } from 'primeng/dynamicdialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import {
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  firstValueFrom,
  startWith,
  switchMap,
} from 'rxjs';

import { ActionsService } from '../../../core/services/actions.service';
import { SHARED } from '../../../shared/components/ui';
import { requestState } from '../../../shared/utils/request-state';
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
  readonly search = new FormControl('', { nonNullable: true });
  readonly selected = signal<string[]>([]);
  readonly saving = signal(false);
  readonly error = signal('');
  private readonly attempt = signal(0);
  readonly loadChoices = toSignal(
    combineLatest([
      this.search.valueChanges.pipe(startWith(''), debounceTime(350), distinctUntilChanged()),
      toObservable(this.attempt),
    ]).pipe(
      switchMap(([search]) =>
        requestState(
          this.loadsService.list({ search, scope: Loadscope.AVAILABLE, pageSize: 20 }),
        ),
      ),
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

  toggle(id: string) {
    if (this.saving()) return;
    this.selected.update((ids) =>
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
    );
  }

  async save() {
    const tripId = this.dialogData?.tripId ?? '';
    const ids = this.selected();
    if (!tripId || !ids.length || this.saving()) return;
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
      this.actions.finish(count === 1 ? 'Load assigned.' : `${count} loads assigned.`);
      this.dialogRef?.close();
    } catch (error) {
      this.selected.set(remaining);
      this.error.set(
        error instanceof Error ? error.message : 'Unable to assign the selected loads.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
