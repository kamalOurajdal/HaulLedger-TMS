import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { combineLatest, firstValueFrom, switchMap } from 'rxjs';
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
  selector: 'app-company-per-diem-policy',
  imports,
  template: ` <section>
    <h2 class="text-xl font-semibold mb-2">Per diem policy</h2>
    <p class="text-(--muted) mb-6">
      These values are company bookkeeping/pay defaults. Tax treatment should be verified
      separately.
    </p>
    @if (loading()) {
      <app-loading-skeleton layout="card" />
    } @else if (loadError()) {
      <app-error-state [message]="loadError()" (retry)="load()" />
    } @else {
      <form [formGroup]="form" (ngSubmit)="save()" class="space-y-6">
        <label class="flex items-center gap-3"
          ><p-toggleswitch formControlName="enabled" ariaLabel="Enable per diem" /> Enable per
          diem</label
        >
        @if (form.controls.enabled.value) {
          <div class="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            @for (field of fields; track field.key) {
              <div class="flex flex-col gap-2">
                <label [for]="'policy-' + field.key">{{ field.label }}</label>
                <p-inputnumber
                  [inputId]="'policy-' + field.key"
                  [formControlName]="field.key"
                  [min]="field.key === 'defaultDailyRate' ? 0.01 : 0"
                  [max]="field.key === 'defaultDailyRate' ? 9999999999 : 100"
                  [maxFractionDigits]="2"
                  [suffix]="field.key === 'defaultDailyRate' ? '' : '%'"
                />
              </div>
            }
          </div>
          <label class="flex items-center gap-3"
            ><p-toggleswitch
              formControlName="requireOvernightTravel"
              ariaLabel="Require overnight travel"
            />
            Require overnight travel</label
          >
          <div class="flex justify-center items-center gap-3">
            <p-toggleswitch
              formControlName="autoSuggestOnTripCompletion"
              ariaLabel="Automatically suggest per diem"
              inputId="autoSuggestOnTripCompletion"
            />
            <label for="autoSuggestOnTripCompletion">
              Automatically suggest per diem when a trip is completed
            </label>
          </div>
          <p class="text-sm text-(--muted)">
            Travel days use {{ timezone }}. When overnight travel is optional, a same-day trip uses
            the full-day percentage.
          </p>
        }
        @if (form.invalid && form.touched) {
          <p class="error-text" role="alert">
            Enter a positive daily rate and percentages from 0 to 100.
          </p>
        }
        <p class="text-sm text-(--muted)">
          Changes apply to new suggestions. Existing amounts stay unchanged.
        </p>
        @if (canManage()) {
          <button pButton type="submit" [loading]="saving()">Save Changes</button>
        }
        @if (saved()) {
          <p role="status">Per diem policy saved.</p>
        }
      </form>
    }
    @if (error()) {
      <p class="error-text" role="alert">{{ error() }}</p>
      <button pButton variant="text" (click)="load()">Retry loading policy</button>
    }
  </section>`,
})
export class CompanyPerDiemPolicyForm {
  readonly canManage = computed(() =>
    ['OWNER', 'ADMIN', 'ACCOUNTANT'].includes(this.auth.user()?.role ?? ''),
  );
  readonly auth = inject(AuthStore);
  private readonly commandDestroy = inject(DestroyRef);
  store = inject(PerDiemsService);
  private fb = inject(FormBuilder).nonNullable;

  saving = signal(false);
  error = signal('');
  saved = signal(false);
  timezone = '';
  form = this.fb.group(
    {
      enabled: false,
      defaultDailyRate: [0, [Validators.required, Validators.min(0)]],
      departureDayPercent: [75, percentValidators],
      fullDayPercent: [100, percentValidators],
      returnDayPercent: [75, percentValidators],
      requireOvernightTravel: true,
      autoSuggestOnTripCompletion: true,
    },
    {
      validators: (c) =>
        c.value.enabled && !(c.value.defaultDailyRate > 0) ? { rate: true } : null,
    },
  );
  fields = [
    { key: 'defaultDailyRate', label: 'Default daily rate ($)' },
    { key: 'departureDayPercent', label: 'Departure day' },
    { key: 'fullDayPercent', label: 'Full day' },
    { key: 'returnDayPercent', label: 'Return day' },
  ];
  private readonly refresh = signal(0);
  private readonly policyState = toSignal(
    combineLatest([toObservable(this.refresh), toObservable(this.auth.company)]).pipe(
      switchMap(() => requestState(this.store.policy())),
    ),
  );
  readonly loading = computed(() => this.policyState()?.loading ?? true);
  readonly loadError = computed(() => this.policyState()?.error ?? '');
  private readonly populate = effect(() => {
    const policy = this.policyState()?.value;
    if (!policy) return;
    this.form.patchValue({
      ...policy,
      defaultDailyRate: Number(policy.defaultDailyRate),
      departureDayPercent: Number(policy.departureDayPercent),
      fullDayPercent: Number(policy.fullDayPercent),
      returnDayPercent: Number(policy.returnDayPercent),
    });
    this.timezone = policy.timezone ?? '';
    this.form.markAsPristine();
    if (!this.canManage()) this.form.disable();
  });
  load() {
    this.refresh.update((value) => value + 1);
  }
  async save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving() || !this.canManage()) return;
    this.saving.set(true);
    this.error.set('');
    this.saved.set(false);
    try {
      const v = this.form.getRawValue();
      await firstValueFrom(
        this.store
          .savePolicy({
            ...v,
            defaultDailyRate: v.defaultDailyRate.toFixed(2),
            departureDayPercent: v.departureDayPercent.toFixed(2),
            fullDayPercent: v.fullDayPercent.toFixed(2),
            returnDayPercent: v.returnDayPercent.toFixed(2),
          })
          .pipe(takeUntilDestroyed(this.commandDestroy)),
      );
      this.form.markAsPristine();
      this.saved.set(true);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.saving.set(false);
    }
  }
}
