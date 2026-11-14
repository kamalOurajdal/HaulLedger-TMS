import { inject } from '@angular/core';
import { map } from 'rxjs';
import { DOCUMENT_TYPES } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field, recordOption, recordOptionsPage, select } from '../../shared/forms/form-schema';
import { FieldType } from '../../shared/types/form-field';
import { LoadsService } from '../loads/loads.service';
import { TripsService } from '../trips/trips.service';
export function documentsFormSections(): FormSection[] {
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
        {
          ...select('tripId', 'Trip', []),
          loadOption: (value) => tripIdService.get(value).pipe(map(recordOption)),
          loadOptions: (search, page, pageSize) =>
            tripIdService.list({ search, page, pageSize }).pipe(map(recordOptionsPage)),
        },
        {
          ...select('loadId', 'Load', []),
          loadOption: (value) => loadIdService.get(value).pipe(map(recordOption)),
          loadOptions: (search, page, pageSize) =>
            loadIdService.list({ search, page, pageSize }).pipe(map(recordOptionsPage)),
        },
      ],
    },
  ];
  return sections;
}
