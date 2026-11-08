import { FieldType } from '../../shared/types/form-field';
import { inject } from '@angular/core';
import { map } from 'rxjs';
import { FormSection } from '../../shared/forms/form-fields';
import { field, select, recordOption, recordOptionsPage } from '../../shared/forms/form-schema';
import { DriversService } from '../drivers/drivers.service';
import { TripsService } from '../trips/trips.service';

export function perDiemsFormSections(): FormSection[] {
  const driverService = inject(DriversService);
  const tripService = inject(TripsService);
  const sections: FormSection[] = [
    {
      label: 'Manual allowance',
      fields: [
        {
          ...select('driverId', 'Driver', [], true),
          loadOption: (value) => driverService.get(value).pipe(map(recordOption)),
          loadOptions: (search, page, pageSize) =>
            driverService.list({ search, page, pageSize }).pipe(map(recordOptionsPage)),
        },
        {
          ...select('tripId', 'Trip', []),
          required: false,
          loadOption: (value) => tripService.get(value).pipe(map(recordOption)),
          loadOptions: (search, page, pageSize) =>
            tripService.list({ search, page, pageSize }).pipe(map(recordOptionsPage)),
        },
        field('date', 'Date', FieldType.Date, true),
        {
          ...field('baseRate', 'Base rate ($)', FieldType.Number, true),
          min: 0.01,
        },
        {
          ...field('percentage', 'Percentage', FieldType.Number, true),
          min: 0.01,
          max: 100,
        },
        field('notes', 'Notes / reason', FieldType.Textarea),
      ],
    },
  ];
  return sections;
}
