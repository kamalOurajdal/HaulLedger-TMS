import { FormSection } from '../../shared/forms/form-fields';
import { field, select } from '../../shared/forms/form-schema';
import { RecordRelations } from '../../shared/utils/record-relations';
export function perDiemsFormSections(data: RecordRelations): FormSection[] {
  const trip = select(
    'tripId',
    'Trip',
    data.trips().map((t) => ({ id: t.id, name: t.tripNumber })),
  );
  const driver = select(
    'driverId',
    'Driver',
    data.drivers().map((d) => ({ id: d.id, name: d.firstName + ' ' + d.lastName })),
    true,
  );
  return [
    {
      label: 'Manual allowance',
      fields: [
        driver,
        { ...trip, required: false },
        field('date', 'Date', 'date', true),
        { ...field('rate', 'Base rate ($)', 'number', true), min: 0.01 },
        { ...field('percentage', 'Percentage', 'number', true), min: 0.01, max: 100 },
        field('notes', 'Notes / reason', 'textarea'),
      ],
    },
  ];
}
