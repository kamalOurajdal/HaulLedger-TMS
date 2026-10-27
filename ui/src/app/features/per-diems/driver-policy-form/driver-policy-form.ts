import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, input, OnInit } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { switchMap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { requestState } from '../../../shared/utils/request-state';
import { PerDiemsService } from '../per-diems.service';
const imports = [
  CommonModule,
  LoadingSkeleton,
  ErrorState,
  ReactiveFormsModule,
  ButtonModule,
  InputNumberModule,
  ToggleSwitchModule,
  SelectModule,
];
const percentValidators = [Validators.required, Validators.min(0), Validators.max(100)];
@Component({
  selector: 'app-driver-per-diem-policy',
  imports,
  template: ` <section [formGroup]="form()" class="mt-6 border-t border-(--border) pt-5 space-y-5">
    <h3 class="text-lg font-semibold">Per diem policy</h3>
    <label class="flex items-center gap-3"
      ><p-toggleswitch formControlName="enabled" ariaLabel="Enable driver per diem" /> Enable per
      diem for this driver</label
    >
    <div class="flex flex-col gap-2">
      <label for="driver-policy-mode">Policy</label
      ><p-select
        inputId="driver-policy-mode"
        formControlName="policyMode"
        [options]="modes"
        optionLabel="label"
        optionValue="value"
      />
    </div>
    @if (form().get('policyMode')?.value === 'CUSTOM') {
      <div class="grid sm:grid-cols-2 gap-4">
        @for (field of fields; track field.key) {
          <div class="flex flex-col gap-2">
            <label [for]="field.key">{{ field.label }}</label
            ><p-inputnumber
              [inputId]="field.key"
              [formControlName]="field.key"
              [min]="field.key === 'customDailyRate' ? 0.01 : 0"
              [max]="field.key === 'customDailyRate' ? 9999999999 : 100"
              [maxFractionDigits]="2"
            />
          </div>
        }
      </div>
      @if (form().invalid && form().touched) {
        <p class="error-text" role="alert">
          Enter a positive rate and all three percentages from 0 to 100.
        </p>
      }
    } @else if (policy(); as p) {
      <dl class="grid grid-cols-2 gap-3 rounded-lg bg-(--bg) p-4">
        <dt>Company daily rate</dt>
        <dd>{{ p.defaultDailyRate | currency }}</dd>
        <dt>Departure / Full / Return</dt>
        <dd>{{ p.departureDayPercent }}% / {{ p.fullDayPercent }}% / {{ p.returnDayPercent }}%</dd>
      </dl>
      <p class="text-sm text-(--muted)">
        Company changes apply automatically to future suggestions.
      </p>
    } @else {
      @if (error()) {
        <app-error-state [message]="error()" />
      } @else {
        <app-loading-skeleton layout="card" />
      }
    }
    @if (policy() && !policy()!.enabled) {
      <p class="text-(--muted)">
        Company per diem is currently disabled. This preference takes effect when the company
        enables it.
      </p>
    }
    <p class="text-sm text-(--muted)">
      HaulLedger tracks company per diem policy. Verify tax treatment separately.
    </p>
  </section>`,
})
export class DriverPerDiemPolicyForm implements OnInit {
  readonly canManage = computed(() =>
    ['OWNER', 'ADMIN', 'ACCOUNTANT'].includes(this.auth.user()?.role ?? ''),
  );
  readonly auth = inject(AuthStore);
  private readonly commandDestroy = inject(DestroyRef);
  form = input.required<FormGroup>();
  store = inject(PerDiemsService);
  private readonly policyState = toSignal(
    toObservable(this.auth.company).pipe(switchMap(() => requestState(this.store.policy()))),
  );
  readonly policy = computed(() => this.policyState()?.value ?? null);
  readonly error = computed(() => this.policyState()?.error ?? '');
  readonly loading = computed(() => this.policyState()?.loading ?? true);
  modes = [
    { label: 'Use Company Default', value: 'COMPANY_DEFAULT' },
    { label: 'Custom', value: 'CUSTOM' },
  ];
  fields = [
    { key: 'customDailyRate', label: 'Daily rate ($)' },
    { key: 'customDepartureDayPercent', label: 'Departure day (%)' },
    { key: 'customFullDayPercent', label: 'Full day (%)' },
    { key: 'customReturnDayPercent', label: 'Return day (%)' },
  ];
  ngOnInit() {
    if (!this.canManage()) this.form().disable();
  }
}
