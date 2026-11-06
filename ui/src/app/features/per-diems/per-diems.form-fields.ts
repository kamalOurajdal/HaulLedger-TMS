import { FieldType } from '../../shared/types/form-field';
import { inject } from '@angular/core';
import { map } from 'rxjs';
import { ActionsService } from '../../core/services/actions.service';
import { FormSection } from '../../shared/forms/form-fields';
import { field, select } from '../../shared/forms/form-schema';
import { recordLabel } from '../../shared/utils/record-label';
import { DriversService } from '../drivers/drivers.service';
import { TripsService } from '../trips/trips.service';
export function perDiemsFormSections(): FormSection[] {
  const editing = inject(ActionsService).title() === 'Edit Per Diem';
  const trip = select('tripId', 'Trip', []);
  const driver = select('driverId', 'Driver', [], true);
  const driverIdService = inject(DriversService);
  const tripIdService = inject(TripsService);
  const sections: FormSection[] = [
    {
      label: 'Manual allowance',
      fields: [
        ...(editing
          ? []
          : [driver, { ...trip, required: false }, field('date', 'Date', FieldType.Date, true)]),
        { ...field('rate', 'Base rate ($)', FieldType.Number, true), min: 0.01 },
        { ...field('percentage', 'Percentage', FieldType.Number, true), min: 0.01, max: 100 },
        field('notes', 'Notes / reason', FieldType.Textarea),
      ],
    },
  ];
  for (const section of sections)
    for (const field of section.fields) {
      if (field.key === 'driverId')
        field.loadOptions = (search) =>
          driverIdService
            .list({ search, pageSize: 100 })
            .pipe(
              map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
            );
      if (field.key === 'tripId')
        field.loadOptions = (search) =>
          tripIdService
            .list({ search, pageSize: 100 })
            .pipe(
              map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
            );
    }
  return sections;
}
