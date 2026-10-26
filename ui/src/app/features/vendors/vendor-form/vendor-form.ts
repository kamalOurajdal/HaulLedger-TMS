import { Component, inject } from '@angular/core';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { compact } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import type { CreateVendorInput } from '../vendors.models';
import { VendorsService } from '../vendors.service';
@Component({
  selector: 'app-vendor-form',
  providers: [{ provide: RECORD_CONTEXT, useExisting: VendorsService }],
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class VendorForm extends RecordForm {
  private service = inject(VendorsService);
  protected override async persist(values: ActionValues) {
    const { s, date } = formValues(values);
    const vendor: CreateVendorInput = compact({
      name: s('name'),
      type: s('type') as CreateVendorInput['type'],
      phone: s('phone'),
      email: s('email'),
      address: s('address'),
      notes: s('notes'),
      status: 'ACTIVE',
    });
    if (this.a.title() === 'Edit Vendor') await this.service.update(this.a.context, vendor);
    else await this.service.create(vendor);
  }
}
