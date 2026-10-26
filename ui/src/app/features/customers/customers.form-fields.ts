import { CUSTOMER_TYPES, ENTITY_STATUSES } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field } from '../../shared/forms/form-schema';
import { RecordRelations } from '../../shared/utils/record-relations';
export function customersFormSections(data: RecordRelations): FormSection[] {
  return [
    {
      label: 'General',
      fields: [
        field('name', 'Customer name', 'text', true),
        {
          ...field('type', 'Type', 'select', true),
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
        field('email', 'Billing email', 'email'),
        field('billingAddress', 'Billing address'),
      ],
    },
    {
      label: 'Terms',
      fields: [
        field('paymentTermsDays', 'Payment terms (days)', 'number', true),
        field('creditLimit', 'Credit limit ($)', 'number'),
        { ...field('status', 'Status', 'select'), options: options([...ENTITY_STATUSES]) },
        field('notes', 'Notes', 'textarea'),
      ],
    },
  ];
}
