import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { InputTextModule } from 'primeng/inputtext';
import { firstValueFrom } from 'rxjs';
import { ActionsService } from '../../../core/services/actions.service';
import { CommandError } from '../../../shared/components/command-error';
import { TrucksService } from '../../trucks/trucks.service';
import { TripsActions } from '../trips-actions';
import { LoadStatus } from '../../loads/loads.models';
import {
  Trip,
  TripLoad,
  TripExecutionMode,
  TripLoadStatus,
  TripLoadOutcome,
  LoadCompletionOutcome,
} from '../trips.models';

@Component({
  selector: 'app-trip-execution-dialog',
  imports: [
    SelectModule,
    CommandError,
    CommonModule,
    FormsModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
  ],
  template: `
    @if (showTrigger() && mode() === executionMode.START) {
      <button
        pButton
        (click)="open(executionMode.START)"
        [disabled]="actions.actionBusy() || busy()"
      >
        Start Trip
      </button>
    } @else if (showTrigger() && mode() === executionMode.COMPLETE) {
      <button
        pButton
        (click)="open(executionMode.COMPLETE)"
        [disabled]="actions.actionBusy() || busy()"
      >
        Complete Trip
      </button>
    }
    <p-dialog
      [header]="
        (mode() === executionMode.START ? 'Start Trip ' : 'Complete Trip ') + trip().tripNumber
      "
      [(visible)]="visible"
      (onHide)="closed.emit()"
      [modal]="true"
      [closable]="!actions.actionBusy() && !busy()"
      [closeOnEscape]="!actions.actionBusy() && !busy()"
      styleClass="w-120 max-w-[95vw]"
    >
      <form (ngSubmit)="submit()" class="flex flex-col gap-4">
        <app-command-error [error]="rowActions.executionError()" />
        <p>Truck {{ trip().truck?.unitNumber }}</p>
        @if (mode() === executionMode.COMPLETE) {
          <section class="flex flex-col gap-3" aria-label="Load outcomes">
            <p>
              Choose what happened to each unfinished load. Recorded deliveries and their earnings
              are preserved. Loads not picked up become available and their eligible unsettled load
              pay is removed.
            </p>
            <div class="flex flex-wrap gap-2">
              <button
                pButton
                type="button"
                variant="outlined"
                [disabled]="actions.actionBusy() || busy()"
                (click)="markAll(loadOutcome.DELIVERED)"
              >
                Mark all as Delivered
              </button>
              <button
                pButton
                type="button"
                variant="outlined"
                [disabled]="actions.actionBusy() || busy()"
                (click)="markAll(loadOutcome.NOT_PICKED_UP)"
              >
                Mark all as Not Picked Up
              </button>
            </div>
            @for (link of assignedLoads(); track link.id) {
              <label [for]="'outcome-' + link.id">{{ link.load?.loadNumber ?? link.loadId }}</label>
              <p-select
                [inputId]="'outcome-' + link.id"
                [name]="'outcome-' + link.id"
                [options]="outcomeOptions"
                optionLabel="label"
                optionValue="value"
                placeholder="Choose an outcome"
                [ngModel]="selections()[link.loadId]"
                (ngModelChange)="selectOutcome(link.loadId, $event)"
                [disabled]="actions.actionBusy() || busy() || isDelivered(link)"
                appendTo="body"
              />
              @if (isDelivered(link)) {
                <small class="text-(--muted)"
                  >Recorded delivery is preserved. Correct this load separately if needed.</small
                >
              }
            } @empty {
              <p>No loads are assigned. Trip pay is based on the driver's applicable pay policy.</p>
            }
          </section>
          <dl class="grid grid-cols-2 gap-2">
            <dt>Start Date</dt>
            <dd>{{ trip().startDate | date: 'medium' }}</dd>
            <dt>Start Odometer</dt>
            <dd>{{ trip().startOdometer | number }} mi</dd>
          </dl>
        }
        <label for="trip-execution-date"
          >{{ mode() === executionMode.START ? 'Start' : 'End' }} Date &amp; Time *</label
        >
        <input
          pInputText
          id="trip-execution-date"
          name="date"
          type="datetime-local"
          required
          [ngModel]="date()"
          (ngModelChange)="date.set($event)"
          [disabled]="actions.actionBusy() || busy()"
        />
        <small class="text-(--muted)">Your local time ({{ timezone }}).</small>
        <label for="trip-execution-odometer"
          >{{ mode() === executionMode.START ? 'Start' : 'End' }} Odometer *</label
        >
        <input
          pInputText
          id="trip-execution-odometer"
          name="odometer"
          type="number"
          min="0"
          step="0.01"
          required
          [ngModel]="odometer()"
          (ngModelChange)="odometer.set($event)"
          [disabled]="actions.actionBusy() || busy()"
          aria-describedby="trip-odometer-help trip-execution-error"
        />
        @if (mode() === executionMode.START) {
          <small id="trip-odometer-help" class="text-(--muted)">
            @if (currentOdometer() !== null) {
              Prefilled from Truck {{ trip().truck?.unitNumber }} current odometer.
            } @else {
              Enter the actual truck dashboard odometer.
            }
          </small>
        } @else {
          <div aria-live="polite" class="flex justify-between gap-4">
            <span>Calculated Trip Miles</span
            ><strong>{{ miles() === null ? '—' : (miles() | number: '1.0-2') + ' mi' }}</strong>
          </div>
        }
        @if (error() || validation()) {
          <p id="trip-execution-error" class="error-text" role="alert">
            {{ error() || validation() }}
          </p>
        }
        <div class="flex justify-end gap-3 mt-4">
          <button
            pButton
            type="button"
            variant="outlined"
            severity="secondary"
            [disabled]="actions.actionBusy() || busy()"
            (click)="visible = false"
          >
            Cancel
          </button>
          <button
            pButton
            type="submit"
            [loading]="busy() || actions.mutating()"
            [disabled]="actions.actionBusy() || busy() || !ready()"
          >
            {{
              busy() || actions.mutating()
                ? mode() === executionMode.START
                  ? 'Starting...'
                  : 'Completing...'
                : mode() === executionMode.START
                  ? 'Start Trip'
                  : 'Complete Trip'
            }}
          </button>
        </div>
      </form>
    </p-dialog>
  `,
})
export class TripExecutionDialog {
  readonly executionMode = TripExecutionMode;
  readonly loadOutcome = TripLoadOutcome;
  readonly outcomeOptions = [
    { label: 'Delivered', value: TripLoadOutcome.DELIVERED },
    { label: 'Not Picked Up', value: TripLoadOutcome.NOT_PICKED_UP },
  ];
  readonly assignedLoads = computed(() =>
    (this.trip().tripLoad_trip ?? []).filter((link) => link.status !== TripLoadStatus.REMOVED),
  );
  readonly selections = signal<Record<string, TripLoadOutcome>>({});
  isDelivered(link: TripLoad) {
    return (
      link.status === TripLoadStatus.COMPLETED ||
      (!!link.load &&
        [LoadStatus.DELIVERED, LoadStatus.INVOICED, LoadStatus.PAID].includes(link.load.status))
    );
  }
  selectOutcome(loadId: string, outcome: TripLoadOutcome) {
    this.selections.update((current) => ({ ...current, [loadId]: outcome }));
  }
  markAll(outcome: TripLoadOutcome) {
    this.selections.set(
      Object.fromEntries(
        this.assignedLoads().map((link) => [
          link.loadId,
          this.isDelivered(link) ? TripLoadOutcome.DELIVERED : outcome,
        ]),
      ),
    );
  }
  readonly actions = inject(ActionsService);

  readonly trip = input.required<Trip>();
  readonly changed = output<void>();
  readonly closed = output<void>();
  readonly showTrigger = input(true);
  readonly initialMode = input<TripExecutionMode>();
  ngOnInit() {
    const mode = this.initialMode();
    if (mode) void this.open(mode);
  }
  readonly rowActions = inject(TripsActions);
  private readonly trucks = inject(TrucksService);
  private readonly destroyRef = inject(DestroyRef);
  readonly timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  visible = false;
  readonly mode = signal(TripExecutionMode.START);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly date = signal('');
  readonly odometer = signal<number | null>(null);
  readonly currentOdometer = signal<number | null>(null);
  readonly miles = computed(() => {
    const start = this.trip().startOdometer,
      end = this.odometer();
    return start != null && end != null && Number.isFinite(end) && end >= Number(start)
      ? Math.round((end - Number(start)) * 100) / 100
      : null;
  });
  readonly validation = computed(() => {
    const reading = this.odometer();
    if (reading != null && (!Number.isFinite(reading) || reading < 0))
      return 'Odometer must be a nonnegative number.';
    if (reading != null && !/^(0|[1-9][0-9]{0,9})(\.[0-9]{1,2})?$/.test(String(reading)))
      return 'Use at most two decimal places.';
    if (this.mode() === TripExecutionMode.COMPLETE) {
      if (!this.trip().tripLoad_trip) return 'Reload the trip to load its assignments.';
      if (this.assignedLoads().some((link) => !this.selections()[link.loadId]))
        return 'Choose an outcome for every load.';
      if (this.trip().startOdometer == null || !this.trip().startDate)
        return 'This trip is missing its start date or odometer. Correct the trip before completing it.';
      if (
        this.trip().deadheadMiles != null &&
        this.miles() != null &&
        Number(this.trip().deadheadMiles) > this.miles()!
      )
        return 'Deadhead miles exceed actual trip miles. Correct the trip’s deadhead miles or end odometer.';
      if (reading != null && reading < Number(this.trip().startOdometer))
        return 'End odometer cannot be lower than the trip start odometer.';
      if (this.date() && new Date(this.date()) < new Date(this.trip().startDate!))
        return 'End date cannot be before the trip start date.';
    }
    if (this.date() && !Number.isFinite(new Date(this.date()).getTime()))
      return 'Enter a valid date and time.';
    return '';
  });
  readonly ready = computed(() => this.odometer() !== null && !!this.date() && !this.validation());
  async open(mode: TripExecutionMode) {
    if (this.actions.actionBusy() || this.busy()) return;
    this.mode.set(mode);
    this.selections.set(
      Object.fromEntries(
        this.assignedLoads()
          .filter((link) => this.isDelivered(link))
          .map((link) => [link.loadId, TripLoadOutcome.DELIVERED]),
      ),
    );
    this.error.set('');
    this.rowActions.executionError.set(null);
    this.odometer.set(null);
    this.currentOdometer.set(null);
    const savedDate =
      mode === TripExecutionMode.START ? this.trip().startDate : this.trip().endDate;
    const now = savedDate ? new Date(savedDate) : new Date();
    this.date.set(
      new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16),
    );
    if (mode === TripExecutionMode.COMPLETE)
      this.odometer.set(this.trip().endOdometer == null ? null : Number(this.trip().endOdometer));
    this.visible = true;
    if (mode === TripExecutionMode.START) {
      this.busy.set(true);
      try {
        const truckId = this.trip().truckId;
        if (!truckId) throw new Error('Assign a truck and driver in Edit Trip before starting.');
        const truck = await firstValueFrom(
          this.trucks.get(truckId).pipe(takeUntilDestroyed(this.destroyRef)),
        );
        const reading = truck.currentOdometer == null ? null : Number(truck.currentOdometer);
        this.currentOdometer.set(reading);
        this.odometer.set(reading);
      } catch (error) {
        this.error.set((error as Error).message);
      } finally {
        this.busy.set(false);
      }
    }
  }
  async submit() {
    if (this.busy() || this.actions.mutating() || !this.ready()) return;
    this.error.set('');
    const success = await this.rowActions.submitExecution(
      this.trip(),
      this.mode(),
      new Date(this.date()).toISOString(),
      String(this.odometer()),
      this.assignedLoads().map((link) => ({
        loadId: link.loadId,
        outcome: this.selections()[link.loadId],
      })) as LoadCompletionOutcome[],
    );
    if (success) {
      this.visible = false;
      this.changed.emit();
    }
  }
}
