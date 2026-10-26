import { FormSection } from '../../shared/forms/form-fields';
import { select } from '../../shared/forms/form-schema';
import { RecordRelations } from '../../shared/utils/record-relations';
export function loadsFormSections(data: RecordRelations): FormSection[] {
  return [
    {
      label: 'Load',
      fields: [
        select(
          'loadId',
          'Available load',
          data
            .loads()
            .filter((l) => !data.activeTripLoad(l.id) && l.status === 'AVAILABLE')
            .map((l) => ({ id: l.id, name: l.loadNumber })),
          true,
        ),
      ],
    },
  ];
}
