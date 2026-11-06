import { FieldType } from '../../shared/types/form-field';
import { inject } from '@angular/core';
import { map } from 'rxjs';
import { DOCUMENT_TYPES } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field, select } from '../../shared/forms/form-schema';
import { recordLabel } from '../../shared/utils/record-label';
import { LoadsService } from '../loads/loads.service';
import { TripsService } from '../trips/trips.service';
export function documentsFormSections(): FormSection[] {
  const trip = select('tripId', 'Trip', []);
  const loadIdService = inject(LoadsService);
  const tripIdService = inject(TripsService);
  const sections: FormSection[] = [
    {
      label: 'Document',
      fields: [
        {
          ...field('type', 'Document type', FieldType.Select, true),
          options: options([...DOCUMENT_TYPES]),
        },
        trip,
        select('loadId', 'Load', []),
      ],
    },
  ];
  for (const section of sections)
    for (const field of section.fields) {
      if (field.key === 'loadId')
        field.loadOptions = (search) =>
          loadIdService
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
