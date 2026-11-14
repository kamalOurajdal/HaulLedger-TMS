import { CommonModule } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { combineLatest, switchMap } from 'rxjs';

// Core & Services
import { AuthStore } from '../../../core/auth/auth-store';
import { requestState } from '../../../shared/utils/request-state';
import { PerDiemsService } from '../per-diems.service';

// PrimeNG Modules
import { DividerModule } from 'primeng/divider';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';

@Component({
  selector: 'app-driver-per-diem-summary',
  standalone: true,
  imports: [CommonModule, TagModule, DividerModule, SkeletonModule, MessageModule],
  template: `
    <p-divider styleClass="my-4" />

    <div class="mt-3">
      <h3 class="font-semibold text-base mb-3 text-(--heading)">Per diem policy</h3>

      @if (policy(); as p) {
        <!-- Status Badges -->
        <div class="flex flex-wrap items-center gap-2 mb-3">
          <p-tag
            [severity]="p.enabled ? 'success' : 'danger'"
            [value]="p.enabled ? 'Enabled' : 'Disabled'"
          />
          <p-tag
            [severity]="p.source === 'COMPANY_DEFAULT' ? 'secondary' : 'info'"
            [value]="p.source === 'COMPANY_DEFAULT' ? 'Company Default' : 'Custom Policy'"
          />
        </div>

        <!-- Rate -->
        <p class="text-2xl font-semibold m-0 text-(--heading)">
          {{ p.dailyRate | currency }}<span class="text-sm font-normal text-(--muted)">/day</span>
        </p>

        <!-- Breakdown -->
        <div class="flex flex-wrap items-center gap-2 text-sm text-(--muted) mt-2">
          <span
            >Departure <strong class="text-(--text)">{{ p.departureDayPercent }}%</strong></span
          >
          <span>•</span>
          <span
            >Full <strong class="text-(--text)">{{ p.fullDayPercent }}%</strong></span
          >
          <span>•</span>
          <span
            >Return <strong class="text-(--text)">{{ p.returnDayPercent }}%</strong></span
          >
        </div>
      } @else {
        @if (error()) {
          <!-- PrimeNG Error Message -->
          <p-message severity="error" styleClass="w-full">{{ error() }}</p-message>
        } @else {
          <!-- PrimeNG Loading Skeletons -->
          <div
            class="flex flex-col gap-3"
            role="status"
            aria-label="Loading per diem policy"
            aria-busy="true"
          >
            <div class="flex gap-2">
              <p-skeleton width="4rem" height="1.5rem" />
              <p-skeleton width="7rem" height="1.5rem" />
            </div>
            <p-skeleton width="6rem" height="2rem" />
            <p-skeleton width="100%" height="1rem" />
          </div>
        }
      }
    </div>
  `,
})
export class DriverPerDiemSummary {
  driverId = input.required<string>();

  private store = inject(PerDiemsService);
  private readonly auth = inject(AuthStore);

  private readonly policyState = toSignal(
    combineLatest([toObservable(this.driverId), toObservable(this.auth.company)]).pipe(
      switchMap(([id]) => requestState(this.store.effective(id))),
    ),
  );

  readonly policy = computed(() => this.policyState()?.value ?? null);
  readonly error = computed(() => this.policyState()?.error ?? '');
}
