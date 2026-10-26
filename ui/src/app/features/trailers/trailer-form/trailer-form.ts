import { Component, inject } from '@angular/core';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { ActionValues, formValues } from '../../../shared/forms/form-values';
import { compact, iso } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import type { CreateTrailerInput, TrailerStatus } from '../trailers.models';
import { TrailersService } from '../trailers.service';
@Component({
  selector: 'app-trailer-form',
  providers: [{ provide: RECORD_CONTEXT, useExisting: TrailersService }],
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class TrailerForm extends RecordForm {
  private service = inject(TrailersService);
  protected override async persist(values: ActionValues) {
    const { s, optionalNumber, date } = formValues(values);
    {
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
      if (this.a.title() === 'Edit Trailer') {
        if (!this.a.context) throw Error('Choose a trailer to edit.');
        await this.service.saveTrailer(this.a.context, trailer);
        return;
      }
      await this.service.addTrailer({
        ...trailer,
      });
    }
  }
}
