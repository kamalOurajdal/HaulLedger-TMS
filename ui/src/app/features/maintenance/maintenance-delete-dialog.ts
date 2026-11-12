import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { CommandError } from '../../shared/components/command-error';
import { MaintenanceActions } from './maintenance-actions';

@Component({
  selector: 'app-maintenance-delete-dialog',
  imports: [CommonModule, ButtonModule, DialogModule, CommandError],
  template: `@if (actions.deletion(); as maintenance) {
    <p-dialog
      [visible]="true"
      (visibleChange)="!$event && close()"
      header="Delete maintenance record?"
      [modal]="true"
      [closable]="!actions.commands.actionBusy()"
      [closeOnEscape]="!actions.commands.actionBusy()"
      styleClass="w-120 max-w-[95vw]"
    >
      <div class="flex flex-col gap-4">
        <p>
          Delete this maintenance record and all {{ maintenance.expenses.length }} active linked
          expenses?
        </p>
        <ul class="rounded-lg border border-(--border) bg-(--surface-alt) px-4">
          @for (expense of maintenance.expenses; track expense.id) {
            <li class="flex justify-between gap-4 py-3 border-b border-(--border) last:border-b-0">
              <span class="min-w-0 wrap-break-word"
                >{{ expense.description || expense.category?.name || 'Expense' }}
                <small class="block text-(--muted)">{{ expense.date | date }}</small>
              </span>
              <span class="shrink-0">{{ expense.amount | currency }}</span>
            </li>
          } @empty {
            <li class="py-3">No linked expenses.</li>
          }
        </ul>
        <p class="font-semibold">Total cost being removed: {{ maintenance.cost | currency }}</p>
        <p class="text-sm text-(--muted)">
          These charges will no longer count toward costs. The records, receipts, and audit history
          are kept. If any expense is tied to a settlement, the entire deletion is blocked.
        </p>
        <app-command-error [error]="actions.deletionError()" />
        <div class="flex flex-wrap justify-end gap-3 mt-4">
          <button
            pButton
            type="button"
            severity="secondary"
            variant="outlined"
            [disabled]="actions.commands.actionBusy()"
            (click)="close()"
          >
            Cancel
          </button>
          <button
            pButton
            type="button"
            severity="danger"
            [loading]="actions.commands.mutating()"
            [disabled]="actions.commands.actionBusy()"
            (click)="actions.submitDeletion()"
          >
            Delete maintenance
          </button>
        </div>
      </div>
    </p-dialog>
  }`,
})
export class MaintenanceDeleteDialog {
  readonly actions = inject(MaintenanceActions);
  close() {
    if (!this.actions.commands.actionBusy()) this.actions.deletion.set(null);
  }
}
