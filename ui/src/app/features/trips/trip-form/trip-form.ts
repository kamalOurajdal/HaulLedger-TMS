
import { Component, inject } from '@angular/core';

import {
  FormFields
} from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { isoDate } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';

import { tripFormSections } from '../trips.form-fields';
import { TripsService } from '../trips.service';
import { CreateTripInput } from '../trips.models';

@Component({
  selector: 'app-trip-form',
  imports: [
    FormFields,
    FormShell,
  ],
  templateUrl: './trip-form.html',
})
export class TripForm extends RecordForm {
  private readonly data = inject(TripsService);

  constructor() {
    super(tripFormSections());

    if (this.editing) {
      this.loadRecord(
        this.data.get(this.actions.context),
        (trip) => ({ ...trip }),
      );
    }
  }

  protected override get successMessage(): string {
    return this.editing ? 'Trip saved.' : 'Trip created.';
  }

  protected override async saveRecord(): Promise<void> {
    const data = this.form.getRawValue();
    const date = data['startDate'];
    console.log(data);
    

    const input = {
      truckId: String(data['truckId'] ?? ''),
      driverId: String(data['driverId'] ?? ''),
      trailerId: String(data['trailerId'] ?? '') || undefined,
      startDate: isoDate(date instanceof Date ? date : null),
      notes: String(data['notes'] ?? ''),
    };

    if (this.editing) {
      await this.execute(
        this.data.update(this.actions.context, data),
      );
    } else {
      await this.execute(this.data.create(input));
    }
  }
}
