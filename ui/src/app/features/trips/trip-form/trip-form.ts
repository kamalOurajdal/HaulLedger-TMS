import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActionsService } from '../../../core/services/actions.service';
import { decimalString, isoDate } from '../../../shared/forms/input-values';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { TripsService } from '../trips.service';

import { FormFields, FormSection } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
@Component({
  selector: 'app-trip-form',
  providers: [{ provide: RECORD_CONTEXT, useExisting: TripsService }],
  imports: [CommonModule, ReactiveFormsModule, FormFields, FormShell],
  templateUrl: './trip-form.html',
})
export class TripForm {
  data = inject(TripsService);
  actions = inject(ActionsService);
  fb = inject(FormBuilder).nonNullable;
  form = this.fb.group({
    truckId: ['', Validators.required],
    driverId: ['', Validators.required],
    trailerId: [''],
    startLocation: ['', [Validators.required, Validators.pattern(/^.+,\s*[A-Za-z]{2}$/)]],
    startDate: [new Date(), Validators.required],
    startOdometer: [0, Validators.min(0)],
    endLocation: [''],
    endDate: this.fb.control<Date | null>(null),
    notes: [''],
  });
  busy(kind: 'truckId' | 'driverId' | 'trailerId', id: string) {
    return this.data
      .trips()
      .some((t) => t[kind] === id && ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'].includes(t.status));
  }
  sections: FormSection[] = [
    {
      label: 'Assignment',
      fields: [
        {
          key: 'truckId',
          label: 'Truck',
          type: 'select',
          required: true,
          options: this.data.trucks().map((t) => ({
            value: t.id,
            label: t.unitNumber,
            detail: `${t.model} · ${t.currentLocation} · ${this.busy('truckId', t.id) ? 'Assigned' : t.status}`,
            disabled: this.busy('truckId', t.id) || /maintenance/i.test(t.status),
          })),
        },
        {
          key: 'driverId',
          label: 'Driver',
          type: 'select',
          required: true,
          options: this.data.drivers().map((d) => ({
            value: d.id,
            label: d.firstName + ' ' + d.lastName,
            detail: `${d.engagementType || 'Company driver'} · ${this.data.isDriverAvailable(d.id) ? 'Available' : d.status === 'ACTIVE' ? 'Assigned' : d.status} · ${d.defaultPayRate || 0} ${d.defaultPayMethod || ''}`,
            disabled: !this.data.isDriverAvailable(d.id),
          })),
        },
        {
          key: 'trailerId',
          label: 'Trailer',
          type: 'select',
          options: this.data.trailers().map((t) => ({
            value: t.id,
            label: t.unitNumber,
            detail: `${t.type} · ${this.busy('trailerId', t.id) ? 'Assigned' : t.status}`,
            disabled: this.busy('trailerId', t.id) || /maintenance/i.test(t.status),
          })),
        },
      ],
    },
    {
      label: 'Trip Details',
      fields: [
        { key: 'startLocation', label: 'Start location (City, ST)', required: true },
        { key: 'startDate', label: 'Start date', type: 'date', required: true },
        { key: 'startOdometer', label: 'Start odometer', type: 'number', min: 0 },
        { key: 'endLocation', label: 'Expected end location (City, ST)' },
        { key: 'endDate', label: 'Expected end date', type: 'date' },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
  ];
  wizard = new FormWorkflow(this.form, this.sections, this.actions);
  constructor() {
    this.form.controls.truckId.valueChanges.subscribe((id) => {
      const t = this.data.trucks().find((t) => t.id === id);
      if (t)
        this.form.patchValue({
          startLocation: t.currentLocation ?? '',
          startOdometer: Number(t.odometer ?? 0),
        });
    });
  }
  save() {
    return this.wizard.submit(async () => {
      const v = this.form.getRawValue();
      await this.data.createTrip({
        ...v,
        trailerId: v.trailerId || undefined,
        startLocation: v.startLocation,
        endLocation: v.endLocation || undefined,
        endDate: isoDate(v.endDate),
        startDate: isoDate(v.startDate),
        startOdometer: decimalString(v.startOdometer),
      });
    }, 'Trip created.');
  }
}
