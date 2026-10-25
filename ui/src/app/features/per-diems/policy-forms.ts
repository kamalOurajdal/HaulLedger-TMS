import { Component, inject, input, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { SelectModule } from 'primeng/select';
import { DriverPerDiemConfig, PerDiemPolicy } from '../../domain/models/per-diem';
import { PerDiemStore } from './per-diem.store';
const imports = [CommonModule, ReactiveFormsModule, ButtonModule, InputNumberModule, ToggleSwitchModule, SelectModule];
const percentValidators = [Validators.required, Validators.min(0), Validators.max(100)];
export function driverPolicyGroup(fb: FormBuilder, value?: DriverPerDiemConfig) {
  return fb.group({
    enabled: [value?.enabled ?? true], policyMode: [value?.policyMode ?? 'COMPANY_DEFAULT'],
    customDailyRate: [value?.customDailyRate ?? null],
    customDepartureDayPercent: [value?.customDepartureDayPercent ?? 75],
    customFullDayPercent: [value?.customFullDayPercent ?? 100],
    customReturnDayPercent: [value?.customReturnDayPercent ?? 75],
  }, { validators: (control: AbstractControl) => {
    const v = control.value;
    if (v.policyMode !== 'CUSTOM') return null;
    return Number.isFinite(v.customDailyRate) && v.customDailyRate > 0 && [v.customDepartureDayPercent, v.customFullDayPercent, v.customReturnDayPercent].every(x => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 100) ? null : { customPolicy: true };
  } });
}
export function driverPolicyValue(value: ReturnType<ReturnType<typeof driverPolicyGroup>['getRawValue']>): DriverPerDiemConfig {
  return { enabled: value.enabled ?? true, policyMode: value.policyMode === 'CUSTOM' ? 'CUSTOM' : 'COMPANY_DEFAULT', customDailyRate: value.policyMode === 'CUSTOM' ? value.customDailyRate : null, customDepartureDayPercent: value.policyMode === 'CUSTOM' ? value.customDepartureDayPercent : null, customFullDayPercent: value.policyMode === 'CUSTOM' ? value.customFullDayPercent : null, customReturnDayPercent: value.policyMode === 'CUSTOM' ? value.customReturnDayPercent : null };
}
@Component({ selector: 'app-company-per-diem-policy', imports, template: `
<section class="rounded-xl border border-(--border) bg-(--surface) p-5 md:p-7">
  <h2 class="text-xl font-semibold mb-2">Per diem policy</h2>
  <p class="text-(--muted) mb-6">These values are company bookkeeping/pay defaults. Tax treatment should be verified separately.</p>
  @if (loading()) { <p role="status">Loading policy…</p> }
  @else {
    <form [formGroup]="form" (ngSubmit)="save()" class="space-y-6">
      <label class="flex items-center gap-3"><p-toggleswitch formControlName="enabled" ariaLabel="Enable per diem" /> Enable per diem</label>
      @if (form.controls.enabled.value) {
        <div class="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          @for (field of fields; track field.key) {
            <div class="flex flex-col gap-2"><label [for]="'policy-' + field.key">{{ field.label }}</label>
              <p-inputnumber [inputId]="'policy-' + field.key" [formControlName]="field.key" [min]="field.key === 'defaultDailyRate' ? 0.01 : 0" [max]="field.key === 'defaultDailyRate' ? 9999999999 : 100" [maxFractionDigits]="2" [suffix]="field.key === 'defaultDailyRate' ? '' : '%'" />
            </div>
          }
        </div>
        <label class="flex items-center gap-3"><p-toggleswitch formControlName="requireOvernightTravel" ariaLabel="Require overnight travel" /> Require overnight travel</label>
        <label class="flex items-center gap-3"><p-toggleswitch formControlName="autoSuggestOnTripCompletion" ariaLabel="Automatically suggest per diem" /> Automatically suggest per diem when a trip is completed</label>
        <p class="text-sm text-(--muted)">Travel days use {{ timezone }}. When overnight travel is optional, a same-day trip uses the full-day percentage.</p>
      }
      @if (form.invalid && form.touched) { <p class="error-text" role="alert">Enter a positive daily rate and percentages from 0 to 100.</p> }
      <p class="text-sm text-(--muted)">Changes apply to new suggestions. Existing amounts stay unchanged.</p>
      @if (store.canManage()) { <button pButton type="submit" [loading]="saving()">Save Changes</button> }
      @if (saved()) { <p role="status">Per diem policy saved.</p> }
    </form>
  }
  @if (error()) { <p class="error-text" role="alert">{{ error() }}</p><button pButton variant="text" (click)="load()">Retry loading policy</button> }
</section>` })
export class CompanyPerDiemPolicyForm implements OnInit {
  store = inject(PerDiemStore); private fb = inject(FormBuilder).nonNullable;
  loading = signal(true); saving = signal(false); error = signal(''); saved = signal(false); timezone = '';
  form = this.fb.group({ enabled: false, defaultDailyRate: [0, [Validators.required, Validators.min(0)]], departureDayPercent: [75, percentValidators], fullDayPercent: [100, percentValidators], returnDayPercent: [75, percentValidators], requireOvernightTravel: true, autoSuggestOnTripCompletion: true }, { validators: c => c.value.enabled && !(c.value.defaultDailyRate > 0) ? { rate: true } : null });
  fields = [{ key: 'defaultDailyRate', label: 'Default daily rate ($)' }, { key: 'departureDayPercent', label: 'Departure day' }, { key: 'fullDayPercent', label: 'Full day' }, { key: 'returnDayPercent', label: 'Return day' }];
  ngOnInit() { void this.load(); }
  async load() { this.loading.set(true); this.error.set(''); try { const policy = await this.store.policy(); this.form.patchValue(policy); this.timezone = policy.timezone ?? ''; if (!this.store.canManage()) this.form.disable(); } catch (e) { this.error.set((e as Error).message); } finally { this.loading.set(false); } }
  async save() { this.form.markAllAsTouched(); if (this.form.invalid || this.saving() || !this.store.canManage()) return; this.saving.set(true); this.error.set(''); this.saved.set(false); try { await this.store.savePolicy(this.form.getRawValue()); this.form.markAsPristine(); this.saved.set(true); } catch (e) { this.error.set((e as Error).message); } finally { this.saving.set(false); } }
}
@Component({ selector: 'app-driver-per-diem-policy', imports, template: `
<section [formGroup]="form()" class="mt-6 border-t border-(--border) pt-5 space-y-5">
  <h3 class="text-lg font-semibold">Per diem policy</h3>
  <label class="flex items-center gap-3"><p-toggleswitch formControlName="enabled" ariaLabel="Enable driver per diem" /> Enable per diem for this driver</label>
  <div class="flex flex-col gap-2"><label for="driver-policy-mode">Policy</label><p-select inputId="driver-policy-mode" formControlName="policyMode" [options]="modes" optionLabel="label" optionValue="value" /></div>
  @if (form().get('policyMode')?.value === 'CUSTOM') {
    <div class="grid sm:grid-cols-2 gap-4">
      @for (field of fields; track field.key) { <div class="flex flex-col gap-2"><label [for]="field.key">{{ field.label }}</label><p-inputnumber [inputId]="field.key" [formControlName]="field.key" [min]="field.key === 'customDailyRate' ? 0.01 : 0" [max]="field.key === 'customDailyRate' ? 9999999999 : 100" [maxFractionDigits]="2" /></div> }
    </div>
    @if (form().invalid && form().touched) { <p class="error-text" role="alert">Enter a positive rate and all three percentages from 0 to 100.</p> }
  } @else if (policy(); as p) {
    <dl class="grid grid-cols-2 gap-3 rounded-lg bg-(--bg) p-4"><dt>Company daily rate</dt><dd>{{ p.defaultDailyRate | currency }}</dd><dt>Departure / Full / Return</dt><dd>{{ p.departureDayPercent }}% / {{ p.fullDayPercent }}% / {{ p.returnDayPercent }}%</dd></dl>
    <p class="text-sm text-(--muted)">Company changes apply automatically to future suggestions.</p>
  } @else { <p class="text-(--muted)">{{ error() || 'Loading company policy…' }}</p> }
  @if (policy() && !policy()!.enabled) { <p class="text-(--muted)">Company per diem is currently disabled. This preference takes effect when the company enables it.</p> }
  <p class="text-sm text-(--muted)">HaulLedger tracks company per diem policy. Verify tax treatment separately.</p>
</section>` })
export class DriverPerDiemPolicyForm implements OnInit {
  form = input.required<FormGroup>(); store = inject(PerDiemStore); policy = signal<PerDiemPolicy | null>(null); error = signal('');
  modes = [{ label: 'Use Company Default', value: 'COMPANY_DEFAULT' }, { label: 'Custom', value: 'CUSTOM' }];
  fields = [{ key: 'customDailyRate', label: 'Daily rate ($)' }, { key: 'customDepartureDayPercent', label: 'Departure day (%)' }, { key: 'customFullDayPercent', label: 'Full day (%)' }, { key: 'customReturnDayPercent', label: 'Return day (%)' }];
  async ngOnInit() { try { this.policy.set(await this.store.policy()); if (!this.store.canManage()) this.form().disable(); } catch (e) { this.error.set((e as Error).message); } }
}
