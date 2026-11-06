import { Component, inject } from '@angular/core';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { formValues } from '../../../shared/forms/form-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { PerDiemsService } from '../per-diems.service';
@Component({
  selector: 'app-per-diem-form',
  imports: [LoadingSkeleton, ErrorState, FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class PerDiemForm extends RecordForm {
  private service = inject(PerDiemsService);
  private readonly editing = this.actions.title() === 'Edit Per Diem';
  constructor() {
    super();
    if (this.editing)
      this.loadRecord(this.service.get(this.actions.context), (record) => ({
        ...record,
        rate: record.baseRate,
      }));
    this.form.patchValue(this.actions.values);
  }
  protected override async saveRecord() {
    const { s,n, date } = formValues(this.form.getRawValue());
    if (this.editing) {
      return this.execute(
        this.service.edit(this.actions.context, {
          baseRate: n('rate'),
          percentage: n('percentage'),
          notes: s('notes'),
        }),
      );
    }
    return this.execute(
      this.service.create({
        driverId: s('driverId'),
        tripId: s('tripId') || undefined,
        date: date('date'),
        baseRate: n('rate'),
        percentage: n('percentage'),
        notes: s('notes'),
      }),
    );
  }
}
