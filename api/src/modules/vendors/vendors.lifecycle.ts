import { ErrorCode } from '../../common/domain/error-code.js';
import { VendorStatus } from './vendors.enums.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
export const vendorLifecycleInclude = {
  _count: {
    select: {
      expense_vendor: {
        where: { deletedAt: null },
      },
      fuelTransaction_vendor: {
        where: { deletedAt: null },
      },
      maintenanceRecord_vendor: {
        where: { deletedAt: null },
      },
    },
  },
} satisfies Prisma.VendorInclude;
type Record = Prisma.VendorGetPayload<{
  include: typeof vendorLifecycleInclude;
}>;
export function vendorLifecycle(row: Record) {
  return {
    delete: eligibility(
      dependency(
        row._count.expense_vendor,
        ErrorCode.EXPENSES_HISTORY,
        'expense(s) linked to this vendor. Deactivate it to retain history.',
      ),
      dependency(
        row._count.fuelTransaction_vendor,
        ErrorCode.FUEL_PURCHASES_HISTORY,
        'fuel purchase(s) linked to this vendor. Deactivate it to retain history.',
      ),
      dependency(
        row._count.maintenanceRecord_vendor,
        ErrorCode.MAINTENANCE_RECORDS_HISTORY,
        'maintenance record(s) linked to this vendor. Deactivate it to retain history.',
      ),
    ),
    ...(row.status === VendorStatus.ACTIVE
      ? { deactivate: eligibility() }
      : { activate: eligibility() }),
  };
}
