import { FieldType } from '../../shared/types/form-field';
import { ASSET_STATUSES, EQUIPMENT_TYPES } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field } from '../../shared/forms/form-schema';
export function trailersFormSections(): FormSection[] {
  return [
    {
      label: 'Trailer',
      fields: [
        field('unitNumber', 'Unit #', FieldType.Text, true),
        {
          ...field('type', 'Type', FieldType.Select, true),
          options: options([...EQUIPMENT_TYPES]),
        },
        field('vin', 'VIN'),
        field('year', 'Year', FieldType.Number),
        field('make', 'Make'),
        field('model', 'Model'),
        field('plate', 'Plate'),
        {
          ...field('status', 'Status', FieldType.Select),
          options: options([...ASSET_STATUSES]),
        },
      ],
    },
    {
      label: 'Compliance',
      fields: [
        field('registrationExpiration', 'Registration expiration', FieldType.Date),
        field('inspectionExpiration', 'Inspection expiration', FieldType.Date),
      ],
    },
  ];
}
