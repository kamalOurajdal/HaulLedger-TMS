import { VENDOR_TYPES } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field } from '../../shared/forms/form-schema';
import { FieldType } from '../../shared/types/form-field';
export function vendorsFormSections(): FormSection[] {
  return [
    {
      label: 'Vendor',
      fields: [
        field('name', 'Vendor name', FieldType.Text, true),
        {
          ...field('type', 'Classification', FieldType.Select, true),
          options: options([...VENDOR_TYPES]),
        },
        field('phone', 'Phone'),
        field('email', 'Email', FieldType.Email),
        field('address', 'Address'),
        field('notes', 'Notes', FieldType.Textarea),
      ],
    },
  ];
}
