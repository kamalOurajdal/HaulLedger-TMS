import { Component, inject } from '@angular/core';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { decimalString } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import type { InvoicePaymentInput } from '../payments.models';
import { PaymentsService } from '../payments.service';
@Component({
  selector: 'app-payment-form',
  providers: [{ provide: RECORD_CONTEXT, useExisting: PaymentsService }],
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class PaymentForm extends RecordForm {
  private service = inject(PaymentsService);
  protected override async persist(values: ActionValues) {
    const { s, n } = formValues(values);
    await this.service.recordPayment(s('invoiceId'), {
      amount: decimalString(n('amount'))!,
      method: s('method') as InvoicePaymentInput['method'],
      referenceNumber: s('referenceNumber'),
      paymentDate: new Date().toISOString(),
    });
  }
}
