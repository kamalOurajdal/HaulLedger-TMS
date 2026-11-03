import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { decimalString } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { InvoicePaymentInput } from '../payments.models';
import { PaymentsService } from '../payments.service';
@Component({
  selector: 'app-payment-form',
  imports: [LoadingSkeleton, ErrorState, FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class PaymentForm extends RecordForm {
  private readonly commandDestroy = inject(DestroyRef);
  private service = inject(PaymentsService);
  constructor() {
    super();
    this.form.patchValue({
      invoiceId: String(this.a.values['invoiceId'] ?? this.a.context),
      amount: Number(this.a.values['amount'] ?? 0),
    });
  }
  protected override async persist(values: ActionValues) {
    const { s, n } = formValues(values);
    await firstValueFrom(
      this.service
        .recordPayment(s('invoiceId'), {
          amount: decimalString(n('amount'))!,
          method: s('method') as InvoicePaymentInput['method'],
          referenceNumber: s('referenceNumber'),
          paymentDate: new Date().toISOString(),
        })
        .pipe(takeUntilDestroyed(this.commandDestroy)),
    );
  }
}
