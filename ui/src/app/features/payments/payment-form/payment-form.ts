import { Component, inject } from '@angular/core';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { formValues } from '../../../shared/forms/form-values';
import { decimalString } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { paymentsFormSections } from '../payments.form-fields';
import { InvoicePaymentInput } from '../payments.models';
import { PaymentsService } from '../payments.service';
@Component({
  selector: 'app-payment-form',
  imports: [LoadingSkeleton, ErrorState, FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class PaymentForm extends RecordForm {
  private service = inject(PaymentsService);
  constructor() {
    super(paymentsFormSections());
    this.form.patchValue({
      invoiceId: String(this.actions.values['invoiceId'] ?? this.actions.context),
      amount: Number(this.actions.values['amount'] ?? 0),
    });
  }
  protected override async saveRecord() {
    const { s, n } = formValues(this.form.getRawValue());
    await this.execute(
      this.service.recordPayment(s('invoiceId'), {
        amount: decimalString(n('amount'))!,
        method: s('method') as InvoicePaymentInput['method'],
        referenceNumber: s('referenceNumber'),
        paymentDate: new Date().toISOString(),
      }),
    );
  }
}
