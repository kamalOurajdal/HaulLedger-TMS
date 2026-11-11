import { Component, inject, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';

import { ActionsService } from '../../../core/services/actions.service';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { decimalString } from '../../../shared/forms/input-values';
import { paymentsFormSections } from '../payments.form-fields';
import { InvoicePaymentInput } from '../payments.models';
import { PaymentsService } from '../payments.service';

@Component({
  selector: 'app-payment-form',
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class PaymentForm {
  readonly actions = inject(ActionsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly form = this.fb.group({
    invoiceId: [
      String(this.actions.values['invoiceId'] ?? this.actions.context),
      Validators.required,
    ],
    amount: [
      Number(this.actions.values['amount'] ?? 0),
      [Validators.required, Validators.min(0.01)],
    ],
    method: this.fb.control<NonNullable<InvoicePaymentInput['method']> | ''>(
      '',
      Validators.required,
    ),
    referenceNumber: [''],
  });
  readonly sections = paymentsFormSections();
  readonly wizard = new FormWorkflow(this.form, this.sections, this.actions, this.destroyRef);
  readonly saveLabel = 'Save';

  private readonly service = inject(PaymentsService);

  save() {
    return this.wizard.submit(async () => {
      const value = this.form.getRawValue();
      await firstValueFrom(
        this.service
          .recordPayment(value.invoiceId, {
            amount: decimalString(value.amount ?? 0)!,
            method: value.method || undefined,
            referenceNumber: value.referenceNumber,
            paymentDate: new Date().toISOString(),
          })
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
    }, 'Payment recorded.');
  }
}
