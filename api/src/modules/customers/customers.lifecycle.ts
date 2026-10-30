import { ErrorCode } from '../../common/domain/error-code.js';
import { CustomerStatus } from './customers.enums.js';
import { retainedInvoiceWhere } from '../invoices/invoices.retention.js';
import { retainedLoadWhere } from '../loads/loads.retention.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
export const customerLifecycleInclude = {
  _count: {
    select: {
      load_customer: { where: retainedLoadWhere },
      invoice_customer: { where: retainedInvoiceWhere },
      payment_customer: true,
    },
  },
} satisfies Prisma.CustomerInclude;
type Record = Prisma.CustomerGetPayload<{
  include: typeof customerLifecycleInclude;
}>;
export function customerLifecycle(row: Record) {
  return {
    delete: eligibility(
      dependency(
        row._count.load_customer,
        ErrorCode.LOADS_HISTORY,
        'active loads or loads with retained history reference this customer. Deactivate it to retain history.',
      ),
      dependency(
        row._count.invoice_customer,
        ErrorCode.INVOICES_HISTORY,
        'active drafts or issued invoices reference this customer. Deactivate it to retain history.',
      ),
      dependency(
        row._count.payment_customer,
        ErrorCode.PAYMENTS_HISTORY,
        'payments reference this customer. Deactivate it to retain history.',
      ),
    ),
    ...(row.status === CustomerStatus.ACTIVE
      ? { deactivate: eligibility() }
      : { activate: eligibility() }),
  };
}
