import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { lifecycleLabels, lifecycleProgress } from '../../domain/models/lifecycle';
import { LifecycleActionsService } from '../services/lifecycle-actions.service';

@Component({
  selector: 'app-lifecycle-dialog',
  imports: [CommonModule, FormsModule, RouterLink, ButtonModule, DialogModule, InputTextModule],
  template: `<p-dialog
    [visible]="!!actions.selection()"
    (visibleChange)="!$event && actions.close()"
    [header]="actions.title()"
    [modal]="true"
    [closable]="!actions.busy()"
    [closeOnEscape]="!actions.busy()"
    styleClass="w-120 max-w-[95vw]"
  >
    @if (actions.selection(); as selected) {
      <form (ngSubmit)="submit()" class="flex flex-col gap-4">
        @if (selected.action) {
          <p>{{ description() }}</p>
        }
        @if (
          selected.action === 'delete' &&
          selected.record.lifecycle?.delete?.allowed &&
          !actions.reasons().length
        ) {
          <p>
            No blocking active or protected dependencies remain. Previously deleted disposable
            records stay in history.
          </p>
        }
        @if (
          selected.record.voidedAt || selected.record.reversedAt || selected.record.cancelledAt
        ) {
          <p>
            {{
              selected.record.voidedAt
                ? 'Voided'
                : selected.record.reversedAt
                  ? 'Reversed'
                  : 'Cancelled'
            }}
            {{
              selected.record.voidedAt || selected.record.reversedAt || selected.record.cancelledAt
                | date: 'medium'
            }}.
          </p>
          <p>
            {{
              selected.record.voidReason ||
                selected.record.reversalReason ||
                selected.record.cancellationReason
            }}
          </p>
        }
        @if (selected.resource === 'trips' && selected.action === 'cancel') {
          <p>
            {{ activeLoads() }} uncompleted load(s) will become available for dispatch.
            {{ selected.record._count?.['expense_trip'] ?? 0 }} active or protected expense(s) and
            {{ selected.record._count?.['fuelTransaction_trip'] ?? 0 }} active or protected fuel
            purchase(s) will remain.
          </p>
        }
        @if (actions.reasons().length) {
          <ul class="list-disc pl-5 space-y-2">
            @for (reason of actions.reasons(); track $index) {
              <li>
                {{ reason.message }}
                @if (reason.href) {
                  <a [routerLink]="reason.href" (click)="actions.close()" class="underline"
                    >View related record</a
                  >
                }
              </li>
            }
          </ul>
        }
        @if (requiresReason() && !actions.reasons().length) {
          <label for="lifecycle-reason">Reason *</label>
          <textarea
            pInputText
            id="lifecycle-reason"
            name="reason"
            rows="3"
            required
            maxlength="2000"
            [disabled]="actions.busy()"
            [ngModel]="reason()"
            (ngModelChange)="reason.set($event)"
          ></textarea>
        }
        @if (startedCancellation() && !actions.reasons().length) {
          <p>
            Start: {{ selected.record.startDate | date: 'medium' }} ·
            {{ selected.record.startOdometer | number }} mi
          </p>
          <label for="lifecycle-end">End date and time *</label>
          <input
            pInputText
            id="lifecycle-end"
            type="datetime-local"
            name="endDate"
            required
            [disabled]="actions.busy()"
            [ngModel]="endDate()"
            (ngModelChange)="endDate.set($event)"
          />
          <small>Your local time ({{ timezone }}).</small>
          <label for="lifecycle-odometer">End odometer *</label>
          <input
            pInputText
            id="lifecycle-odometer"
            type="number"
            min="0"
            step="0.01"
            name="endOdometer"
            required
            [disabled]="actions.busy()"
            [ngModel]="endOdometer()"
            (ngModelChange)="endOdometer.set($event)"
          />
          <p aria-live="polite">
            Actual miles: {{ miles() === null ? '—' : (miles() | number: '1.0-2') }}
          </p>
        }
        @if (actions.error() || validation()) {
          <p class="error-text" role="alert">{{ actions.error() || validation() }}</p>
        }
        <div class="flex justify-end gap-3 mt-4">
          <button
            pButton
            type="button"
            severity="secondary"
            variant="outlined"
            [disabled]="actions.busy()"
            (click)="actions.close()"
          >
            {{ selected.action ? 'Back' : 'Close' }}
          </button>
          @if (
            selected.action &&
            !actions.reasons().length &&
            selected.record.lifecycle?.[selected.action]?.allowed
          ) {
            <button
              pButton
              type="submit"
              [severity]="selected.action === 'activate' ? 'primary' : 'danger'"
              [loading]="actions.busy()"
              [disabled]="actions.busy() || !ready()"
            >
              {{ actions.busy() ? progress[selected.action] : labels[selected.action] }}
            </button>
          }
          @if (alternative(); as action) {
            <button
              pButton
              type="button"
              severity="secondary"
              [disabled]="actions.busy()"
              (click)="actions.perform(selected.resource, selected.record, selected.label, action)"
            >
              {{ labels[action] }} {{ selected.label }}
            </button>
          }
        </div>
      </form>
    }
  </p-dialog>`,
})
export class LifecycleDialog {
  readonly actions = inject(LifecycleActionsService);
  readonly labels = lifecycleLabels;
  readonly progress = lifecycleProgress;
  readonly timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  readonly reason = signal('');
  readonly endDate = signal('');
  readonly endOdometer = signal<number | null>(null);
  private selectedId = '';
  private readonly reset = effect(() => {
    const selected = this.actions.selection(),
      key = selected ? `${selected.resource}/${selected.record.id}/${selected.action ?? ''}` : '';
    if (key !== this.selectedId) {
      this.reason.set('');
      this.endDate.set('');
      this.endOdometer.set(null);
      this.selectedId = key;
    }
  });
  readonly requiresReason = computed(() =>
    ['cancel', 'void', 'reverse'].includes(this.actions.selection()?.action ?? ''),
  );
  readonly alternative = computed(() => {
    const selected = this.actions.selection();
    if (
      !selected ||
      (selected.action && selected.action !== 'delete') ||
      selected.record.lifecycle?.delete?.allowed
    )
      return undefined;
    return (['deactivate', 'archive', 'void', 'cancel'] as const).find(
      (action) => selected.record.lifecycle?.[action]?.allowed,
    );
  });
  readonly startedCancellation = computed(() => {
    const s = this.actions.selection();
    return (
      s?.resource === 'trips' &&
      s.action === 'cancel' &&
      (!!s.record.startedAt || s.record.startOdometer != null || s.record.status === 'IN_PROGRESS')
    );
  });
  readonly activeLoads = computed(
    () =>
      this.actions
        .selection()
        ?.record.tripLoad_trip?.filter((link) =>
          ['ASSIGNED', 'DISPATCHED', 'IN_PROGRESS'].includes(link.status),
        ).length ?? 0,
  );
  readonly miles = computed(() => {
    const start = this.actions.selection()?.record.startOdometer,
      end = this.endOdometer();
    return start != null && end != null && end >= Number(start) ? end - Number(start) : null;
  });
  readonly validation = computed(() => {
    if (!this.startedCancellation()) return '';
    const row = this.actions.selection()!.record,
      end = this.endOdometer();
    if (
      end != null &&
      (!Number.isFinite(end) ||
        end < Number(row.startOdometer) ||
        !/^(0|[1-9][0-9]{0,9})(\.[0-9]{1,2})?$/.test(String(end)))
    )
      return 'End odometer must be at least the start reading, with at most two decimal places.';
    if (
      this.endDate() &&
      (!Number.isFinite(new Date(this.endDate()).getTime()) ||
        new Date(this.endDate()) < new Date(row.startDate!))
    )
      return 'End date must be on or after the trip start date.';
    return '';
  });
  readonly ready = computed(
    () =>
      (!this.requiresReason() || !!this.reason().trim()) &&
      !this.validation() &&
      (!this.startedCancellation() || (!!this.endDate() && this.endOdometer() != null)),
  );
  readonly description = computed(() => {
    const s = this.actions.selection();
    if (!s?.action) return '';
    if (s.action === 'reverse')
      return 'This reverses the internal payment and its invoice allocations. Invoice balances will be recalculated. This does not send a bank refund. The original payment remains in history.';
    if (s.action === 'cancel')
      return s.resource === 'trips'
        ? 'Cancel this trip and preserve its expenses, fuel, mileage, documents, and completed deliveries.'
        : 'Cancel this load and retain its operational and financial history. This does not cancel a trip.';
    if (s.action === 'deactivate')
      return 'This record will be excluded from new assignments and selections. Existing trips, costs, invoices, and driver obligations remain unchanged.';
    if (s.action === 'activate')
      return 'Make this record available for new assignments and selections again.';
    if (s.action === 'void')
      return s.resource === 'settlements'
        ? 'Void this unpaid settlement and release eligible pay sources and per diems. The original amounts and line items remain in history.'
        : s.resource === 'invoices'
          ? 'Void this issued invoice. Its number, amounts, line items, and loads remain in history; it will no longer be collectible.'
          : 'Void this erroneous cost. The expense and any linked fuel or maintenance record remain in history and no longer count as effective costs. Existing maintenance schedules are retained.';
    if (s.action === 'remove-adjustment')
      return 'Remove this unsettled reimbursement or deduction. The original business expense remains unchanged.';
    if (s.action === 'archive' || s.action === 'dismiss')
      return 'Keep this item and its source history. Its documents and any created loads, expenses, or fuel purchases remain unchanged.';
    if (s.resource === 'documents')
      return 'Remove this document from active views. This does not delete its parent business record. The stored file is retained.';
    if (s.resource === 'fuel' || s.resource === 'maintenance')
      return 'Remove this erroneous record and its linked expense together. Retained history is preserved; the cost will no longer count in totals.';
    if (s.resource === 'settlements')
      return 'Delete this unpaid draft and release its eligible source reservations. Expenses, per diems, and pay source records are retained.';
    return 'Remove this unused or safely removable record from active views. Retained business relationships and audit history are preserved.';
  });
  submit() {
    if (!this.ready()) return;
    return this.actions.submit({
      ...(this.requiresReason() ? { reason: this.reason().trim() } : {}),
      ...(this.startedCancellation()
        ? {
            endDate: new Date(this.endDate()).toISOString(),
            endOdometer: String(this.endOdometer()),
          }
        : {}),
    });
  }
}
