import { Component, inject } from '@angular/core';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { PerDiemsService } from '../per-diems.service';
@Component({
  selector: 'app-per-diem-form',
  providers: [{ provide: RECORD_CONTEXT, useExisting: PerDiemsService }],
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class PerDiemForm extends RecordForm {
  private service = inject(PerDiemsService);
  protected override async persist(values: ActionValues) {
    const { s, date } = formValues(values);
    const okay = await this.service.mutate(() =>
      this.service.create({
        driverId: s('driverId'),
        tripId: s('tripId') || undefined,
        date: date('date'),
        baseRate: s('rate'),
        percentage: s('percentage'),
        notes: s('notes'),
      }),
    );
    if (!okay) throw Error(this.service.error());
  }
}
