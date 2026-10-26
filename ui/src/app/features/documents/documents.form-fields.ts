import { DOCUMENT_TYPES } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field, select } from '../../shared/forms/form-schema';
import { RecordRelations } from '../../shared/utils/record-relations';
export function documentsFormSections(data: RecordRelations): FormSection[] {
  const trip = select(
    'tripId',
    'Trip',
    data.trips().map((t) => ({ id: t.id, name: t.tripNumber })),
  );
  return [
    {
      label: 'Document',
      fields: [
        {
          ...field('type', 'Document type', 'select', true),
          options: options([...DOCUMENT_TYPES]),
        },
        trip,
        select(
          'loadId',
          'Load',
          data.loads().map((l) => ({ id: l.id, name: l.loadNumber })),
        ),
      ],
    },
  ];
}
