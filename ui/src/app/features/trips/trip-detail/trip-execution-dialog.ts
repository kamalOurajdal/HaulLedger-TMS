import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { firstValueFrom } from 'rxjs';
import { TrucksService } from '../../trucks/trucks.service';
import { Trip } from '../trips.models';
import { TripsService } from '../trips.service';

@Component({
  selector: 'app-trip-execution-dialog',
  imports: [CommonModule, FormsModule, ButtonModule, DialogModule, InputTextModule],
  template: `
    @if (trip().status === 'PLANNED' || trip().status === 'DISPATCHED') {
      <button pButton (click)="open('start')" [disabled]="busy()">Start Trip</button>
    } @else if (trip().status === 'IN_PROGRESS') {
      <button pButton (click)="open('complete')" [disabled]="busy()">Complete Trip</button>
    }
    <p-dialog
      [header]="(mode() === 'start' ? 'Start Trip ' : 'Complete Trip ') + trip().tripNumber"
      [(visible)]="visible"
      [modal]="true"
      [closable]="!busy()"
      [closeOnEscape]="!busy()"
      styleClass="w-120 max-w-[95vw]"
    >
      <form (ngSubmit)="submit()" class="flex flex-col gap-4">
        <p>Truck {{ trip().truck?.unitNumber }}</p>
        @if (mode() === 'complete') {
          <dl class="grid grid-cols-2 gap-2">
            <dt>Start Date</dt>
            <dd>{{ trip().startDate | date: 'medium' }}</dd>
            <dt>Start Odometer</dt>
            <dd>{{ trip().startOdometer | number }} mi</dd>
          </dl>
        }
        <label for="trip-execution-date"
          >{{ mode() === 'start' ? 'Start' : 'End' }} Date &amp; Time *</label
        >
        <input
          pInputText
          id="trip-execution-date"
          name="date"
          type="datetime-local"
          required
          [ngModel]="date()"
          (ngModelChange)="date.set($event)"
          [disabled]="busy()"
        />
        <small class="text-(--muted)">Your local time ({{ timezone }}).</small>
        <label for="trip-execution-odometer"
          >{{ mode() === 'start' ? 'Start' : 'End' }} Odometer *</label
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
          [disabled]="busy()"
          aria-describedby="trip-odometer-help trip-execution-error"
        />
        @if (mode() === 'start') {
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
            [disabled]="busy()"
            (click)="visible = false"
          >
            Cancel
          </button>
          <button pButton type="submit" [loading]="busy()" [disabled]="busy() || !ready()">
            {{
              busy()
                ? mode() === 'start'
                  ? 'Starting...'
                  : 'Completing...'
                : mode() === 'start'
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
  readonly trip = input.required<Trip>();
  readonly changed = output<void>();
  private readonly trips = inject(TripsService);
  private readonly trucks = inject(TrucksService);
  private readonly destroyRef = inject(DestroyRef);
  readonly timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  visible = false;
  readonly mode = signal<'start' | 'complete'>('start');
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
    if (
      this.mode() === 'start' &&
      reading != null &&
      this.currentOdometer() !== null &&
      reading < this.currentOdometer()!
    )
      return 'Start odometer cannot be lower than the truck current odometer.';
    if (this.mode() === 'complete') {
      if (this.trip().startOdometer == null || !this.trip().startDate)
        return 'This trip is missing its start date or odometer. Correct the trip before completing it.';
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
  async open(mode: 'start' | 'complete') {
    if (this.busy()) return;
    this.mode.set(mode);
    this.error.set('');
    this.odometer.set(null);
    this.currentOdometer.set(null);
    const now = new Date();
    this.date.set(
      new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16),
    );
    this.visible = true;
    if (mode === 'start') {
      this.busy.set(true);
      try {
        const truck = await firstValueFrom(
          this.trucks.get(this.trip().truckId).pipe(takeUntilDestroyed(this.destroyRef)),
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
    if (this.busy() || !this.ready()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const date = new Date(this.date()).toISOString(),
        odometer = String(this.odometer());
      const request =
        this.mode() === 'start'
          ? this.trips.startTrip(this.trip().id, { startDate: date, startOdometer: odometer })
          : this.trips.completeTrip(this.trip().id, { endDate: date, endOdometer: odometer });
      await firstValueFrom(request.pipe(takeUntilDestroyed(this.destroyRef)));
      this.visible = false;
      this.changed.emit();
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
