import { FieldType } from '../../shared/types/form-field';
import { inject } from '@angular/core';
import { map } from 'rxjs';
import { PAYMENT_METHODS } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field, select } from '../../shared/forms/form-schema';
import { recordLabel } from '../../shared/utils/record-label';
import { InvoicesService } from '../invoices/invoices.service';
export function paymentsFormSections(): FormSection[] {
  const invoiceIdService = inject(InvoicesService);
  const sections: FormSection[] = [
    {
      label: 'Payment',
      fields: [
        select('invoiceId', 'Invoice', [], true),
        field('amount', 'Amount ($)', FieldType.Number, true),
        {
          ...field('method', 'Method', FieldType.Select, true),
          options: options([...PAYMENT_METHODS]),
        },
        field('referenceNumber', 'Reference #'),
      ],
    },
  ];
  for (const section of sections)
    for (const field of section.fields) {
      if (field.key === 'invoiceId')
        field.loadOptions = (search) =>
          invoiceIdService
            .list({ search, pageSize: 100 })
            .pipe(
              map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
            );
    }
  return sections;
}
