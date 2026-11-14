import { inject } from '@angular/core';
import { map } from 'rxjs';
import { PAYMENT_METHODS } from '../../core/config/domain-options';
import { FormSection, options } from '../../shared/forms/form-fields';
import { field, recordOption, recordOptionsPage, select } from '../../shared/forms/form-schema';
import { FieldType } from '../../shared/types/form-field';
import { InvoicesService } from '../invoices/invoices.service';
export function paymentsFormSections(): FormSection[] {
  const invoiceIdService = inject(InvoicesService);
  const sections: FormSection[] = [
    {
      label: 'Payment',
      fields: [
        {
          ...select('invoiceId', 'Invoice', [], true),
          loadOption: (value) => invoiceIdService.get(value).pipe(map(recordOption)),
          loadOptions: (search, page, pageSize) =>
            invoiceIdService.list({ search, page, pageSize }).pipe(map(recordOptionsPage)),
        },
        field('amount', 'Amount ($)', FieldType.Number, true),
        {
          ...field('method', 'Method', FieldType.Select, true),
          options: options([...PAYMENT_METHODS]),
        },
        field('referenceNumber', 'Reference #'),
      ],
    },
  ];
  return sections;
}
