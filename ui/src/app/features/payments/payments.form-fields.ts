import { PAYMENT_METHODS } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field, select } from '../../shared/forms/form-schema';
import { RecordRelations } from '../../shared/utils/record-relations';
export function paymentsFormSections(data: RecordRelations): FormSection[] {
  return [
    {
      label: 'Payment',
      fields: [
        select(
          'invoiceId',
          'Invoice',
          data
            .invoices()
            .filter((i) => i.status !== 'DRAFT' && i.status !== 'VOID' && data.balance(i.id) > 0)
            .map((i) => ({
              id: i.id,
              name: `${i.invoiceNumber} · $${data.balance(i.id).toFixed(2)} remaining`,
            })),
          true,
        ),
        field('amount', 'Amount ($)', 'number', true),
        {
          ...field('method', 'Method', 'select', true),
          options: options([...PAYMENT_METHODS]),
        },
        field('referenceNumber', 'Reference #'),
      ],
    },
  ];
}
