import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { CommandError } from '../../shared/components/command-error';
import { tripCancellationValidation } from './trip-cancellation';
import { TripsActions } from './trips-actions';

@Component({
  selector: 'app-trip-cancel-dialog',
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    CommandError,
    DatePicker,
  ],
  template: `@if (actions.cancellation(); as trip) {
    <p-dialog
      [visible]="true"
      (visibleChange)="!$event && close()"
      [header]="'Cancel ' + trip.tripNumber + '?'"
      [modal]="true"
      [closable]="!actions.commands.actionBusy()"
      [closeOnEscape]="!actions.commands.actionBusy()"
      styleClass="w-120 max-w-[95vw]"
    >
      <form (ngSubmit)="submit()" class="flex flex-col gap-4">
        <p>
          Cancel this trip and preserve its expenses, fuel, mileage, documents, and completed
          deliveries.
        </p>
        <section class="rounded-lg border border-(--border) bg-(--surface-alt) p-4">
          <h3 class="m-0 text-sm font-semibold text-(--heading)">What will happen</h3>
          <ul class="mt-3 mb-0 list-disc space-y-2 pl-5 leading-relaxed">
            @for (effect of actions.cancellationEffects(trip); track $index) {
              <li>{{ effect }}</li>
            }
          </ul>
        </section>
        <p>Start: {{ trip.startDate | date: 'medium' }} · {{ trip.startOdometer | number }} mi</p>
        <label for="trip-cancel-end">End date and time *</label>
        <p-datepicker
          [showIcon]="true"
          appendTo="body"
          [iconDisplay]="'input'"
          [showTime]="true"
          name="endDate"
          id="trip-cancel-end"
          [disabled]="actions.commands.actionBusy()"
          [ngModel]="endDate()"
          (ngModelChange)="endDate.set($event)"
        />
        <small>Your local time ({{ timezone }}).</small>
        <label for="trip-cancel-odometer">End odometer *</label>
        <input
          pInputText
          id="trip-cancel-odometer"
          type="number"
          min="0"
          step="0.01"
          name="endOdometer"
          required
          [disabled]="actions.commands.actionBusy()"
          [ngModel]="endOdometer()"
          (ngModelChange)="endOdometer.set($event)"
        />
        <p aria-live="polite">
          Actual miles: {{ miles() === null ? '—' : (miles() | number: '1.0-2') }}
        </p>
        @if (endDate() && endOdometer() !== null && validation()) {
          <p role="alert" class="error-text">{{ validation() }}</p>
        }
        <app-command-error [error]="actions.cancellationError()" />
        <div class="flex flex-wrap justify-end gap-3 mt-4">
          <button
            pButton
            type="button"
            severity="secondary"
            variant="outlined"
            [disabled]="actions.commands.actionBusy()"
            (click)="close()"
          >
            Back
          </button>
          <button
            pButton
            type="submit"
            severity="danger"
            [loading]="actions.commands.mutating()"
            [disabled]="actions.commands.actionBusy() || !!validation()"
          >
            Cancel trip
          </button>
        </div>
      </form>
    </p-dialog>
  }`,
})
export class TripCancelDialog {
  readonly actions = inject(TripsActions);
  readonly timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  readonly endDate = signal('');
  readonly endOdometer = signal<number | null>(null);
  private readonly resetInputs = effect(() => {
    this.actions.cancellation()?.id;
    this.endDate.set('');
    this.endOdometer.set(null);
  });
  readonly validation = computed(() => {
    const trip = this.actions.cancellation();
    return trip
      ? tripCancellationValidation(trip, this.endDate(), this.endOdometer())
      : 'No trip selected.';
  });
  readonly miles = computed(() => {
    const start = this.actions.cancellation()?.startOdometer,
      end = this.endOdometer();
    return start != null && end != null && end >= Number(start) ? end - Number(start) : null;
  });
  close() {
    if (!this.actions.commands.actionBusy()) this.actions.cancellation.set(null);
  }
  submit() {
    if (this.validation()) return;
    return this.actions.submitCancellation({
      endDate: new Date(this.endDate()).toISOString(),
      endOdometer: String(this.endOdometer()),
    });
  }
}
