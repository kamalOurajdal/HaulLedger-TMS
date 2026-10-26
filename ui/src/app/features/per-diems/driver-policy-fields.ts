import { CommonModule } from '@angular/common';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { DriverPerDiemConfig } from './per-diems.models';
const imports = [
  CommonModule,
  ReactiveFormsModule,
  ButtonModule,
  InputNumberModule,
  ToggleSwitchModule,
  SelectModule,
];
const percentValidators = [Validators.required, Validators.min(0), Validators.max(100)];
export function driverPolicyGroup(fb: FormBuilder, value?: DriverPerDiemConfig | null) {
  return fb.group(
    {
      enabled: [value?.enabled ?? true],
      policyMode: [value?.policyMode ?? 'COMPANY_DEFAULT'],
      customDailyRate: [value?.customDailyRate == null ? null : Number(value.customDailyRate)],
      customDepartureDayPercent: [Number(value?.customDepartureDayPercent ?? 75)],
      customFullDayPercent: [Number(value?.customFullDayPercent ?? 100)],
      customReturnDayPercent: [Number(value?.customReturnDayPercent ?? 75)],
    },
    {
      validators: (control: AbstractControl) => {
        const v = control.value;
        if (v.policyMode !== 'CUSTOM') return null;
        return Number.isFinite(v.customDailyRate) &&
          v.customDailyRate > 0 &&
          [v.customDepartureDayPercent, v.customFullDayPercent, v.customReturnDayPercent].every(
            (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 100,
          )
          ? null
          : { customPolicy: true };
      },
    },
  );
}
export function driverPolicyValue(
  value: ReturnType<ReturnType<typeof driverPolicyGroup>['getRawValue']>,
): DriverPerDiemConfig {
  return {
    enabled: value.enabled ?? true,
    policyMode: value.policyMode === 'CUSTOM' ? 'CUSTOM' : 'COMPANY_DEFAULT',
    customDailyRate:
      value.policyMode === 'CUSTOM' && value.customDailyRate != null
        ? value.customDailyRate.toFixed(2)
        : null,
    customDepartureDayPercent:
      value.policyMode === 'CUSTOM' && value.customDepartureDayPercent != null
        ? value.customDepartureDayPercent.toFixed(2)
        : null,
    customFullDayPercent:
      value.policyMode === 'CUSTOM' && value.customFullDayPercent != null
        ? value.customFullDayPercent.toFixed(2)
        : null,
    customReturnDayPercent:
      value.policyMode === 'CUSTOM' && value.customReturnDayPercent != null
        ? value.customReturnDayPercent.toFixed(2)
        : null,
  };
}
