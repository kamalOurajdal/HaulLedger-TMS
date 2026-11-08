import { Component, inject } from '@angular/core';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { formValues } from '../../../shared/forms/form-values';
import { compact, decimalString } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { customersFormSections } from '../customers.form-fields';
import { CreateCustomerInput } from '../customers.models';
import { CustomersService } from '../customers.service';
@Component({
  selector: 'app-customer-form',
  imports: [LoadingSkeleton, ErrorState, FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class CustomerForm extends RecordForm {
  private service = inject(CustomersService);

  constructor() {
    super(customersFormSections());
    if (this.actions.title().startsWith('Edit '))
      this.loadRecord(this.service.get(this.actions.context), (record) => ({ ...record }));
  }

  protected override async saveRecord() {
    const { s, n } = formValues(this.form.getRawValue());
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
    if (this.actions.title() === 'Edit Customer')
      await this.execute(this.service.update(this.actions.context, customer));
    else await this.execute(this.service.create(customer));
  }
}
