import { ASSET_STATUSES } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field } from '../../shared/forms/form-schema';
import { RecordRelations } from '../../shared/utils/record-relations';
export function trucksFormSections(data: RecordRelations): FormSection[] {
  return [
    {
      label: 'Vehicle',
      fields: [
        field('unitNumber', 'Unit Number', 'text', true),
        field('vin', 'VIN'),
        { ...field('year', 'Year', 'number'), min: 1900, max: 2200 },
        field('make', 'Make'),
        field('model', 'Model'),
        field('plate', 'License Plate'),
        field('state', 'Plate State'),
        {
          ...field('status', 'Status', 'select', true),
          options: options([...ASSET_STATUSES]),
        },
        { ...field('odometer', 'Current Odometer', 'number'), min: 0 },
      ],
    },
    {
      label: 'Compliance',
      fields: [
        field('registrationExpiration', 'Registration Expiration', 'date'),
        field('inspectionExpiration', 'Inspection Expiration', 'date'),
        field('insuranceExpiration', 'Insurance Expiration', 'date'),
      ],
    },
  ];
}
