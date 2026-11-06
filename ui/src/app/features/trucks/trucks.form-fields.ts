import { FieldType } from '../../shared/types/form-field';
import { ASSET_STATUSES } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field } from '../../shared/forms/form-schema';
export function trucksFormSections(): FormSection[] {
  return [
    {
      label: 'Vehicle',
      fields: [
        field('unitNumber', 'Unit Number', FieldType.Text, true),
        field('vin', 'VIN'),
        { ...field('year', 'Year', FieldType.Number), min: 1900, max: 2200 },
        field('make', 'Make'),
        field('model', 'Model'),
        field('plate', 'License Plate'),
        field('state', 'Plate State'),
        {
          ...field('status', 'Status', FieldType.Select, true),
          options: options([...ASSET_STATUSES]),
        },
        { ...field('currentOdometer', 'Current Odometer', FieldType.Number), min: 0 },
      ],
    },
    {
      label: 'Compliance',
      fields: [
        field('registrationExpiration', 'Registration Expiration', FieldType.Date),
        field('inspectionExpiration', 'Inspection Expiration', FieldType.Date),
        field('insuranceExpiration', 'Insurance Expiration', FieldType.Date),
      ],
    },
  ];
}
