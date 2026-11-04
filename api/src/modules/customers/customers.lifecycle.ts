import { ErrorCode } from '../../common/domain/error-code.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
export const customerLifecycleInclude = {
  _count: {
    select: {
      load_customer: {
        where: {
          deletedAt: null,
        },
      },
      invoice_customer: true,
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
        'load(s) linked to this customer. Deactivate it to retain history.',
      ),
      dependency(
        row._count.invoice_customer,
        ErrorCode.INVOICES_HISTORY,
        'invoice(s) linked to this customer. Deactivate it to retain history.',
      ),
      dependency(
        row._count.payment_customer,
        ErrorCode.PAYMENTS_HISTORY,
        'payments reference this customer. Deactivate it to retain history.',
      ),
    ),
  };
}
