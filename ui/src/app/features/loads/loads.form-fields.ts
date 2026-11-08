import { inject } from '@angular/core';
import { map } from 'rxjs';
import { FormSection } from '../../shared/forms/form-fields';
import { select, recordOption } from '../../shared/forms/form-schema';
import { recordLabel } from '../../shared/utils/record-label';
import { LoadsService } from '../loads/loads.service';
export function loadsFormSections(): FormSection[] {
  const loadIdService = inject(LoadsService);
  const sections: FormSection[] = [
    {
      label: 'Load',
      fields: [
        {
          ...select('loadId', 'Available load', [], true), 
          loadOption: (value) => loadIdService.get(value).pipe(map(recordOption)),
          loadOptions: (search) =>
            loadIdService
              .list({ search, pageSize: 100 })
              .pipe(
                map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
              )
        }
      ],
    },
  ];
  return sections;
}
