import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { injectFormDialogData } from '../../../shared/forms/form-dialog-data';
import { FormFields, FormSection } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { decimalString } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { SettlementsService } from '../settlements.service';

@Component({
  selector: 'app-earning-correction-form',
  providers: [FormWorkflow],
  imports: [FormFields, FormShell],
  template: `<app-form-shell
    [wizard]="wizard"
    saveLabel="Save correction"
    (save)="save()"
    (cancel)="wizard.close()"
  >
    @if (wizard.step() === 0) {
      <p class="text-sm text-(--muted) mb-4">
        This records an audited correction to an unreserved earning. Its original pay terms and
        calculation inputs remain in the history.
      </p>
      <app-form-fields [form]="form" [fields]="sections[0].fields" />
    }
  </app-form-shell>`,
})
export class EarningCorrectionForm {
  private readonly dialog = injectFormDialogData<{ amount: number }>();
  private readonly data = inject(SettlementsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly form = this.fb.group({
    amount: [this.dialog.values?.amount ?? 0, [Validators.required, Validators.min(0)]],
    reason: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(1000)]],
  });
  readonly sections: FormSection[] = [
    {
      label: 'Correction',
      fields: [
        {
          key: 'amount',
          label: 'Corrected earning ($)',
          type: FieldType.Number,
          required: true,
          min: 0,
        },
        { key: 'reason', label: 'Reason for correction', type: FieldType.Textarea, required: true },
      ],
    },
  ];
  readonly wizard = inject(FormWorkflow);
  constructor() {
    this.wizard.init(this.form, this.sections);
  }
  save() {
    return this.wizard.submit(async () => {
      const value = this.form.getRawValue();
      await firstValueFrom(
        this.data
          .correctEarning(this.dialog.recordId!, {
            amount: decimalString(value.amount)!,
            reason: value.reason.trim(),
          })
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
    }, 'Earning correction saved.');
  }
}
