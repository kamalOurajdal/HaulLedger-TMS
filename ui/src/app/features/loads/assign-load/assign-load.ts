import { Component, inject } from '@angular/core';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { LoadsService } from '../loads.service';
@Component({
  selector: 'app-assign-load',
  providers: [{ provide: RECORD_CONTEXT, useExisting: LoadsService }],
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class AssignLoadForm extends RecordForm {
  private service = inject(LoadsService);
  protected override async persist(values: ActionValues) {
    const { s, n, optionalNumber, date } = formValues(values);
    await this.service.dispatchLoadToTrip(s('loadId'), this.a.context);
  }
}
