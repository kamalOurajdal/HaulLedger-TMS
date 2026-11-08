import { FieldType } from '../../shared/types/form-field';
import { inject } from '@angular/core';
import { map } from 'rxjs';
import { DOCUMENT_TYPES } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field, select, recordOption } from '../../shared/forms/form-schema';
import { recordLabel } from '../../shared/utils/record-label';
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
          loadOptions: (search) =>
            tripIdService
              .list({ search, pageSize: 100 })
              .pipe(
                map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
              ),
        },
        {
          ...select('loadId', 'Load', []),
          loadOption: (value) => loadIdService.get(value).pipe(map(recordOption)),
          loadOptions: (search) =>
            loadIdService
              .list({ search, pageSize: 100 })
              .pipe(
                map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
              ),
        },
      ],
    },
  ];
  return sections;
}
