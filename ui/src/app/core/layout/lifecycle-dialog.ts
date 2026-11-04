import type { MaintenanceRecord } from '../../features/maintenance/maintenance.models';
import type { Expense } from '../../features/expenses/expenses.models';
import { AppRessource } from '../config/domain-options';
import { TripStatus, TripLoadStatus } from '../../features/trips/trips.models';
import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import {
  LifecycleAction,
  lifecycleEligibility,
  lifecycleLabels,
  lifecycleProgress,
} from '../../domain/models/lifecycle';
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
        @if (maintenanceDeletion(); as maintenance) {
          <p>
            Delete this maintenance record and all {{ maintenance.expenses.length }} active linked
            expenses?
          </p>
          <ul
            class="divide-y divide-(--border) rounded-lg border border-(--border) bg-(--surface-alt) px-4"
          >
            @for (expense of maintenance.expenses; track expense.id) {
              <li class="flex justify-between gap-4 py-3">
                <span class="min-w-0 break-words"
                  >{{ expense.description || expense.category?.name || 'Expense'
                  }}<small class="block text-(--muted)">{{ expense.date | date }}</small></span
                >
                <span class="shrink-0">{{ expense.amount | currency }}</span>
              </li>
            } @empty {
              <li class="py-3">No linked expenses.</li>
            }
          </ul>
          <p class="font-semibold">Total cost being removed: {{ maintenance.cost | currency }}</p>
          <p class="text-sm text-(--muted)">
            These charges will no longer count toward costs. The records, receipts, and audit
            history are kept. If any expense is tied to a settlement, the entire deletion is
            blocked.
          </p>
        } @else if (deletionConfirmation(); as confirmation) {
          <p class="m-0 leading-relaxed">
            You are about to permanently delete this {{ confirmation.item }}.
          </p>
          <section
            aria-labelledby="deletion-effects-heading"
            class="rounded-lg border border-(--border) bg-(--surface-alt) p-4"
          >
            <h3 id="deletion-effects-heading" class="m-0 text-sm font-semibold text-(--heading)">
              What will happen
            </h3>
            <ul class="mt-3 mb-0 list-disc space-y-2 pl-5 leading-relaxed">
              @for (effect of confirmation.effects; track $index) {
                <li>{{ effect }}</li>
              }
            </ul>
          </section>
          <p class="m-0 flex items-center gap-2 font-semibold text-(--danger)">
            <i class="pi pi-exclamation-triangle shrink-0" aria-hidden="true"></i>
            This cannot be undone.
          </p>
        } @else if (selected.action) {
          <p>{{ description() }}</p>
        }
        @if (selected.record.cancelledAt) {
          <p>
            Cancelled
            {{ selected.record.cancelledAt | date: 'medium' }}.
          </p>
          <p>
            {{ selected.record.cancellationReason }}
          </p>
        }
        @if (selected.resource === resource.TRIPS && selected.action === action.CANCEL) {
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
        @if (requiresReason()) {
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
        @if (startedCancellation()) {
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
        <div class="flex flex-wrap justify-end gap-3 mt-4">
          <button
            pButton
            type="button"
            severity="secondary"
            variant="outlined"
            [disabled]="actions.busy()"
            (click)="actions.close()"
          >
            {{ deletionConfirmation() ? 'Cancel' : selected.action ? 'Back' : 'Close' }}
          </button>
          @if (selected.action) {
            <button
              pButton
              type="submit"
              [severity]="selected.action === action.ACTIVATE ? 'primary' : 'danger'"
              [loading]="actions.busy()"
              [disabled]="actions.busy() || !ready()"
            >
              {{
                actions.busy()
                  ? progress[selected.action]
                  : (deletionConfirmation()?.confirmLabel ?? labels[selected.action])
              }}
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
  readonly action = LifecycleAction;
  readonly resource = AppRessource;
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
  readonly requiresReason = computed(
    () => this.actions.selection()?.action === LifecycleAction.CANCEL,
  );
  readonly alternative = computed(() => {
    const selected = this.actions.selection();
    if (
      !selected ||
      (selected.action && selected.action !== LifecycleAction.DELETE) ||
      selected.record.lifecycle?.delete?.allowed
    )
      return undefined;
    return [LifecycleAction.DEACTIVATE, LifecycleAction.ARCHIVE, LifecycleAction.CANCEL].find(
      (action) => lifecycleEligibility(selected.record, action)?.allowed,
    );
  });
  readonly startedCancellation = computed(() => {
    const s = this.actions.selection();
    return (
      s?.resource === AppRessource.TRIPS &&
      s.action === LifecycleAction.CANCEL &&
      [TripStatus.PLANNED, TripStatus.DISPATCHED, TripStatus.IN_PROGRESS].some(
        (status) => status === s.record.status,
      ) &&
      (!!s.record.startedAt ||
        s.record.startOdometer != null ||
        s.record.status === TripStatus.IN_PROGRESS)
    );
  });
  readonly activeLoads = computed(
    () =>
      this.actions
        .selection()
        ?.record.tripLoad_trip?.filter((link) =>
          [TripLoadStatus.ASSIGNED, TripLoadStatus.DISPATCHED, TripLoadStatus.IN_PROGRESS].some(
            (status) => status === link.status,
          ),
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
  readonly maintenanceDeletion = computed(() => {
    const selected = this.actions.selection();
    return selected?.resource === AppRessource.MAINTENANCE &&
      selected.action === LifecycleAction.DELETE
      ? (selected.record as MaintenanceRecord)
      : null;
  });
  readonly deletionConfirmation = computed(() => {
    const selected = this.actions.selection();
    if (selected?.action !== LifecycleAction.DELETE) return null;
    switch (selected.resource) {
      case AppRessource.PER_DIEMS:
        return {
          item: 'per diem',
          confirmLabel: 'Delete per diem',
          effects: [
            "The driver's daily allowance will be deleted.",
            'If it is included in a draft settlement, it will also be removed from that settlement. Its per diem total and net pay will decrease.',
          ],
        };
      case AppRessource.SETTLEMENTS:
        return {
          item: 'settlement',
          confirmLabel: 'Delete settlement',
          effects: [
            'The settlement and all its pay items will be deleted.',
            'Per diems included in this settlement will return to Approved and can be added to another settlement.',
          ],
        };
      case AppRessource.INVOICES:
        return {
          item: 'invoice',
          confirmLabel: 'Delete invoice',
          effects: [
            'The invoice and all its charges will be deleted.',
            'All payment records for this invoice will also be deleted.',
            'Linked loads will be available to invoice again if they have no other active invoice.',
          ],
        };
      default:
        return null;
    }
  });
  readonly description = computed(() => {
    const s = this.actions.selection();
    if (!s?.action) return '';
    if (s.action === LifecycleAction.CANCEL)
      return s.resource === AppRessource.TRIPS
        ? 'Cancel this trip and preserve its expenses, fuel, mileage, documents, and completed deliveries.'
        : 'Cancel this load and retain its operational and financial history. This does not cancel a trip.';
    if (s.action === LifecycleAction.DEACTIVATE)
      return 'This record will be excluded from new assignments and selections. Existing trips, costs, invoices, and driver obligations remain unchanged.';
    if (s.action === LifecycleAction.ACTIVATE)
      return 'Make this record available for new assignments and selections again.';
    if (s.action === LifecycleAction.REMOVE_ADJUSTMENT)
      return 'Remove this unsettled reimbursement or deduction. The original business expense remains unchanged.';
    if (s.action === LifecycleAction.ARCHIVE || s.action === LifecycleAction.DISMISS)
      return 'Keep this item and its source history. Its documents and any created loads, expenses, or fuel purchases remain unchanged.';
    if (s.resource === AppRessource.DOCUMENTS)
      return 'Remove this document from active views. This does not delete its parent business record. The stored file is retained.';
    if (s.resource === AppRessource.FUEL)
      return 'Remove this erroneous record and its linked expense together. Retained history is preserved; the cost will no longer count in totals.';
    if (s.resource === AppRessource.MAINTENANCE_SCHEDULES)
      return 'Delete this schedule and stop its reminders. Completed maintenance records and their expenses will be kept.';
    if (
      s.resource === AppRessource.EXPENSES &&
      (s.record as Expense).fuelTransaction_expense?.some((fuel) => !fuel.deletedAt)
    )
      return 'Delete this expense and its linked fuel purchase together. Both will be removed from active views and totals. Receipts and audit history are preserved.';
    if (s.resource === AppRessource.PAYMENTS)
      return 'Permanently delete this payment. The invoice balance, invoice status, and linked load statuses will be recalculated. This action cannot be undone.';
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
