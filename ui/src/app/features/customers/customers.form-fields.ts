import { CUSTOMER_TYPES, ENTITY_STATUSES } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field } from '../../shared/forms/form-schema';
import { FieldType } from '../../shared/types/form-field';
export function customersFormSections(): FormSection[] {
  return [
    {
      label: 'General',
      fields: [
        field('name', 'Customer name', FieldType.Text, true),
        {
          ...field('type', 'Type', FieldType.Select, true),
          options: options([...CUSTOMER_TYPES]),
        },
        field('mcNumber', 'MC number'),
        field('dotNumber', 'DOT number'),
      ],
    },
    {
      label: 'Contact & Billing',
      fields: [
        field('contactName', 'Contact name'),
        field('phone', 'Phone'),
        field('email', 'Billing email', FieldType.Email),
        field('billingAddress', 'Billing address'),
      ],
    },
    {
      label: 'Terms',
      fields: [
        field('paymentTermsDays', 'Payment terms (days)', FieldType.Number, true),
        field('creditLimit', 'Credit limit ($)', FieldType.Number),
        { ...field('status', 'Status', FieldType.Select), options: options([...ENTITY_STATUSES]) },
        field('notes', 'Notes', FieldType.Textarea),
      ],
    },
  ];
}
