import { VENDOR_TYPES } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field } from '../../shared/forms/form-schema';
import { RecordRelations } from '../../shared/utils/record-relations';
export function vendorsFormSections(data: RecordRelations): FormSection[] {
  return [
    {
      label: 'Vendor',
      fields: [
        field('name', 'Vendor name', 'text', true),
        {
          ...field('type', 'Classification', 'select', true),
          options: options([...VENDOR_TYPES]),
        },
        field('phone', 'Phone'),
        field('email', 'Email', 'email'),
        field('address', 'Address'),
        field('notes', 'Notes', 'textarea'),
      ],
    },
  ];
}
