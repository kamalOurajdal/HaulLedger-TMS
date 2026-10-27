import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';

export type SkeletonLayout = 'list' | 'detail' | 'dashboard' | 'cards' | 'form' | 'table' | 'card';

/** Bounded, structural placeholders. Only the enclosing region announces loading. */
@Component({
  selector: 'app-loading-skeleton',
  imports: [SkeletonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0', 'aria-busy': 'true' },
  template: `
    <span class="sr-only" role="status">{{ label() }}</span>
    <div aria-hidden="true" class="skeleton-layout" [class.skeleton-form]="layout() === 'form'">
      @if (layout() !== 'table' && layout() !== 'form' && layout() !== 'card') {
        <div class="flex flex-wrap items-center justify-between gap-4 mb-7">
          <div class="grid gap-3 flex-1 min-w-0">
            <p-skeleton width="40%" height="2rem" />
            <p-skeleton width="65%" height="1rem" />
          </div>
          <p-skeleton width="8rem" height="2.75rem" />
        </div>
        <div class="stats-grid">
          @for (card of cards; track card) {
            <div class="panel panel-pad grid gap-4">
              <p-skeleton width="60%" height="0.875rem" />
              <p-skeleton width="75%" height="2rem" />
              <p-skeleton width="45%" height="0.75rem" />
            </div>
          }
        </div>
      }
      @if (layout() === 'card') {
        <div class="panel panel-pad grid gap-4">
          <p-skeleton width="50%" height="1rem" />
          <p-skeleton width="70%" height="1.5rem" />
          <p-skeleton width="90%" height="1rem" />
        </div>
      } @else if (layout() === 'form') {
        <div class="flex gap-3 mb-6">
          @for (tab of tabs; track tab) {
            <p-skeleton width="5rem" height="2rem" />
          }
        </div>
        <div class="form-grid">
          @for (field of fields; track field) {
            <div class="grid gap-2 min-w-0">
              <p-skeleton width="45%" height="0.875rem" />
              <p-skeleton width="100%" height="2.75rem" />
            </div>
          }
        </div>
        <div class="flex justify-end gap-3 mt-6">
          <p-skeleton width="6rem" height="2.75rem" />
          <p-skeleton width="8rem" height="2.75rem" />
        </div>
      } @else if (layout() === 'cards' || layout() === 'dashboard') {
        <div class="grid gap-5 md:grid-cols-2">
          @for (card of cards; track card) {
            <div class="panel panel-pad grid gap-5">
              <p-skeleton width="50%" height="1.25rem" />
              <p-skeleton width="100%" height="5rem" />
              <p-skeleton width="70%" height="1rem" />
            </div>
          }
        </div>
      } @else {
        @if (layout() === 'detail') {
          <div class="panel panel-pad flex flex-wrap gap-4 mb-5">
            @for (tab of tabs; track tab) {
              <p-skeleton width="7rem" height="2.5rem" />
            }
          </div>
        }
        <div class="panel">
          <div class="panel-heading"><p-skeleton width="12rem" height="2.5rem" /></div>
          <div class="overflow-hidden">
            @for (row of rows; track row) {
              <div class="skeleton-table-row">
                @for (width of widths; track $index) {
                  <p-skeleton [width]="width" height="0.875rem" />
                }
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class LoadingSkeleton {
  layout = input<SkeletonLayout>('list');
  label = input('Loading records…');
  readonly cards = [0, 1, 2, 3];
  readonly fields = [0, 1, 2, 3, 4, 5];
  readonly tabs = [0, 1, 2];
  readonly rows = [0, 1, 2, 3, 4, 5, 6, 7];
  readonly widths = ['75%', '90%', '65%', '55%', '70%'];
}

@Component({
  selector: 'app-error-state',
  imports: [ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0 my-4' },
  template: `
    <div class="error-state" role="alert">
      <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
      <div class="min-w-0 flex-1">
        <h3>{{ title() }}</h3>
        <p class="mt-1 text-sm wrap-anywhere">{{ message() }}</p>
      </div>
      @if (retryable()) {
        <button
          pButton
          type="button"
          severity="secondary"
          variant="outlined"
          [disabled]="busy()"
          (click)="retry.emit()"
        >
          Retry
        </button>
      }
    </div>
  `,
})
export class ErrorState {
  title = input('Unable to load records');
  message = input('Check your connection and try again.');
  busy = input(false);
  retryable = input(true);
  retry = output<void>();
}

@Component({
  selector: 'app-refresh-indicator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `<div class="refresh-indicator" role="status">
    <span class="refresh-dot" aria-hidden="true"></span>{{ label() }}
  </div>`,
})
export class RefreshIndicator {
  label = input('Updating records…');
}
