import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { combineLatest, switchMap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { requestState } from '../../../shared/utils/request-state';
import { PerDiemsService } from '../per-diems.service';
@Component({
  selector: 'app-driver-per-diem-summary',
  imports: [CommonModule, LoadingSkeleton, ErrorState],
  template: ` <div class="mt-5 border-t border-(--border) pt-4">
    <h3 class="font-semibold mb-2">Per diem policy</h3>
    @if (policy(); as p) {
      <p>
        {{ p.enabled ? 'Enabled' : 'Disabled' }} ·
        {{ p.source === 'COMPANY_DEFAULT' ? 'Company Default' : 'Custom Policy' }}
      </p>
      <p class="mt-2 font-semibold">{{ p.dailyRate | currency }}/day</p>
      <p class="text-sm text-(--muted) mt-1">
        Departure {{ p.departureDayPercent }}% · Full {{ p.fullDayPercent }}% · Return
        {{ p.returnDayPercent }}%
      </p>
    } @else {
      @if (error()) {
        <app-error-state [message]="error()" />
      } @else {
        <app-loading-skeleton layout="card" />
      }
    }
  </div>`,
})
export class DriverPerDiemSummary {
  private readonly commandDestroy = inject(DestroyRef);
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
