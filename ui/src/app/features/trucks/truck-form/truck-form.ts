import { Component, inject } from '@angular/core';
import { Validators } from '@angular/forms';
import { FormFields } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { formValues } from '../../../shared/forms/form-values';
import { compact, decimalString, iso } from '../../../shared/forms/input-values';
import { RecordForm } from '../../../shared/forms/record-form';
import { trucksFormSections } from '../trucks.form-fields';
import { CreateTruckInput } from '../trucks.models';
import { TrucksService } from '../trucks.service';
@Component({
  selector: 'app-truck-form',
  imports: [FormFields, FormShell],
  templateUrl: '../../../shared/forms/record-form.html',
})
export class TruckForm extends RecordForm {
  private service = inject(TrucksService);

  constructor() {
    super(trucksFormSections());
    this.form.controls['year'].addValidators(Validators.pattern(/^\d{4}$/));
    this.form.patchValue({ year: null, currentOdometer: null });
    if (this.actions.title().startsWith('Edit '))
      this.loadRecord(this.service.get(this.actions.context), (record) => ({ ...record }));
  }

  protected override async saveRecord() {
    const { s, optionalNumber, date } = formValues(this.form.getRawValue());
    const truck: CreateTruckInput = compact({
      unitNumber: s('unitNumber'),
      model: s('model'),
      make: s('make'),
      year: optionalNumber('year'),
      vin: s('vin'),
      plate: s('plate'),
      state: s('state'),
      currentOdometer: decimalString(optionalNumber('currentOdometer')),
      status: (s('status') || 'AVAILABLE') as CreateTruckInput['status'],
      registrationExpiration: iso(date('registrationExpiration')) ?? null,
      inspectionExpiration: iso(date('inspectionExpiration')) ?? null,
      insuranceExpiration: iso(date('insuranceExpiration')) ?? null,
    });
    if (this.actions.title() === 'Edit Truck') {
      if (!this.actions.context) throw Error('Choose a truck to edit.');
      await this.execute(this.service.saveTruck(this.actions.context, truck));
      return;
    }
    await this.execute(this.service.addTruck(truck));
  }
}
