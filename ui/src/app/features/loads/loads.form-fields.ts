import { inject } from '@angular/core';
import { map } from 'rxjs';
import { FormSection } from '../../shared/forms/form-fields';
import { select, recordOption, recordOptionsPage } from '../../shared/forms/form-schema';
import { LoadsService } from '../loads/loads.service';
import { Loadscope } from './loads.models';
export function loadsFormSections(): FormSection[] {
  const loadIdService = inject(LoadsService);
  const sections: FormSection[] = [
    {
      label: 'Load',
      fields: [
        {
          ...select('loadId', 'Available load', [], true),
          loadOption: (value) => loadIdService.get(value).pipe(map(recordOption)),
          loadOptions: (search, page, pageSize) =>
            loadIdService.list({ search, page, scope: Loadscope.AVAILABLE, pageSize }).pipe(map(recordOptionsPage)),
        },
      ],
    },
  ];
  return sections;
}
