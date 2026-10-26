import { ASSET_STATUSES, EQUIPMENT_TYPES } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field } from '../../shared/forms/form-schema';
import { RecordRelations } from '../../shared/utils/record-relations';
export function trailersFormSections(data: RecordRelations): FormSection[] {
  return [
    {
      label: 'Trailer',
      fields: [
        field('unitNumber', 'Unit #', 'text', true),
        {
          ...field('type', 'Type', 'select', true),
          options: options([...EQUIPMENT_TYPES]),
        },
        field('vin', 'VIN'),
        field('year', 'Year', 'number'),
        field('make', 'Make'),
        field('model', 'Model'),
        field('plate', 'Plate'),
        {
          ...field('status', 'Status', 'select'),
          options: options([...ASSET_STATUSES]),
        },
      ],
    },
    {
      label: 'Compliance',
      fields: [
        field('registrationExpiration', 'Registration expiration', 'date'),
        field('inspectionExpiration', 'Inspection expiration', 'date'),
      ],
    },
  ];
}
