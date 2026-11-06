import { Component, inject } from '@angular/core';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { formValues } from '../../../shared/forms/form-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { LoadsService } from '../loads.service';
@Component({
  selector: 'app-assign-load',
  imports: [LoadingSkeleton, ErrorState, FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class AssignLoadForm extends RecordForm {
  private service = inject(LoadsService);
  protected override async saveRecord() {
    const { s } = formValues(this.form.getRawValue());
    await this.execute(this.service.dispatchToTrip(s('loadId'), this.actions.context));
  }
}
