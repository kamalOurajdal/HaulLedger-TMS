import { Component, inject } from '@angular/core';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { formValues } from '../../../shared/forms/form-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { loadsFormSections } from '../loads.form-fields';
import { LoadsService } from '../loads.service';
@Component({
  selector: 'app-assign-load',
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class AssignLoadForm extends RecordForm {
  private service = inject(LoadsService);
  
  constructor() {
    super(loadsFormSections());
  }

  protected override async saveRecord() {
    const { s } = formValues(this.form.getRawValue());
    await this.execute(this.service.dispatchToTrip(s('loadId'), this.actions.context));
  }
}
