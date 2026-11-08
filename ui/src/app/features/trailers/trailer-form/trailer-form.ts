import { Component, inject } from '@angular/core';
import { Validators } from '@angular/forms';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { formValues } from '../../../shared/forms/form-values';
import { compact, iso } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { trailersFormSections } from '../trailers.form-fields';
import { CreateTrailerInput, TrailerStatus } from '../trailers.models';
import { TrailersService } from '../trailers.service';
@Component({
  selector: 'app-trailer-form',
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class TrailerForm extends RecordForm {
  private service = inject(TrailersService);

  constructor() {
    super(trailersFormSections());
    this.form.controls['year'].addValidators(Validators.pattern(/^\d{4}$/));
    this.form.patchValue({ year: null });
    if (this.actions.title().startsWith('Edit '))
      this.loadRecord(this.service.get(this.actions.context), (record) => ({ ...record }));
  }

  protected override async saveRecord() {
    const { s, optionalNumber, date } = formValues(this.form.getRawValue());
    const trailer: CreateTrailerInput = compact({
      unitNumber: s('unitNumber'),
      type: s('type') as CreateTrailerInput['type'],
      vin: s('vin'),
      year: optionalNumber('year'),
      make: s('make'),
      model: s('model'),
      plate: s('plate'),
      status: (s('status') || 'AVAILABLE') as TrailerStatus,
      registrationExpiration: iso(date('registrationExpiration')) ?? null,
      inspectionExpiration: iso(date('inspectionExpiration')) ?? null,
    });
    if (this.actions.title() === 'Edit Trailer') {
      if (!this.actions.context) throw Error('Choose a trailer to edit.');
      await this.execute(this.service.saveTrailer(this.actions.context, trailer));
      return;
    }
    await this.execute(this.service.addTrailer(trailer));
  }
}
