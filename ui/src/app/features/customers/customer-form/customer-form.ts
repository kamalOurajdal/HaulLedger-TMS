import { Component, inject } from '@angular/core';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { compact, decimalString } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import type { CreateCustomerInput } from '../customers.models';
import { CustomersService } from '../customers.service';
@Component({
  selector: 'app-customer-form',
  providers: [{ provide: RECORD_CONTEXT, useExisting: CustomersService }],
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class CustomerForm extends RecordForm {
  private service = inject(CustomersService);
  protected override async persist(values: ActionValues) {
    const { s, n, date } = formValues(values);
    const customer: CreateCustomerInput = compact({
      name: s('name'),
      type: s('type') as CreateCustomerInput['type'],
      mcNumber: s('mcNumber'),
      dotNumber: s('dotNumber'),
      contactName: s('contactName'),
      phone: s('phone'),
      email: s('email'),
      billingAddress: s('billingAddress'),
      paymentTermsDays: n('paymentTermsDays'),
      creditLimit: decimalString(n('creditLimit')),
      status: (s('status') || 'ACTIVE') as CreateCustomerInput['status'],
      notes: s('notes'),
    });
    if (this.a.title() === 'Edit Customer') await this.service.update(this.a.context, customer);
    else await this.service.create(customer);
  }
}
