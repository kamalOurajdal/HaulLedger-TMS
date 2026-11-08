import { Component, inject } from '@angular/core';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { formValues } from '../../../shared/forms/form-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { perDiemsFormSections } from '../per-diems.form-fields';
import { PerDiemsService } from '../per-diems.service';
@Component({
  selector: 'app-per-diem-form',
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class PerDiemForm extends RecordForm {
  private service = inject(PerDiemsService);
  constructor() {
    super(perDiemsFormSections());
    if (this.editing)
      this.loadRecord(this.service.get(this.actions.context), (record) => ({
        ...record,
        rate: record.baseRate,
      }));
    
    console.log("Action values => ", this.actions.values)
    this.form.patchValue(this.actions.values);
  }
  protected override async saveRecord() {
    const { s, date } = formValues(this.form.getRawValue());
    if (this.editing) {
      return this.execute(
        this.service.edit(this.actions.context, {
          driverId: s('driverId'),
          tripId: s('tripId') || undefined,
          date: date('date'),
          baseRate: s('baseRate'),
          percentage: s('percentage'),
          notes: s('notes'),
        }),
      );
    }
    return this.execute(
      this.service.create({
        driverId: s('driverId'),
        tripId: s('tripId') || undefined,
        date: date('date'),
        baseRate: s('baseRate'),
        percentage: s('percentage'),
        notes: s('notes'),
      }),
    );
  }
}
