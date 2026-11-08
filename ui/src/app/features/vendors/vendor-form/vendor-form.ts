import { Component, inject } from '@angular/core';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { formValues } from '../../../shared/forms/form-values';
import { compact } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { vendorsFormSections } from '../vendors.form-fields';
import { CreateVendorInput } from '../vendors.models';
import { VendorsService } from '../vendors.service';
@Component({
  selector: 'app-vendor-form',
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class VendorForm extends RecordForm {
  private service = inject(VendorsService);

  constructor() {
    super(vendorsFormSections());
    if (this.actions.title().startsWith('Edit '))
      this.loadRecord(this.service.get(this.actions.context), (record) => ({ ...record }));
  }

  protected override async saveRecord() {
    const { s } = formValues(this.form.getRawValue());
    const vendor: CreateVendorInput = compact({
      name: s('name'),
      type: s('type') as CreateVendorInput['type'],
      phone: s('phone'),
      email: s('email'),
      address: s('address'),
      notes: s('notes'),
      status: 'ACTIVE',
    });
    if (this.actions.title() === 'Edit Vendor')
      await this.execute(this.service.update(this.actions.context, vendor));
    else await this.execute(this.service.create(vendor));
  }
}
