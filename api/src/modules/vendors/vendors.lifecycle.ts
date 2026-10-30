import { ErrorCode } from '../../common/domain/error-code.js';
import { VendorStatus } from './vendors.enums.js';
import {
  retainedExpenseWhere,
  retainedFuelWhere,
  retainedMaintenanceWhere,
} from '../expenses/expenses.retention.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
export const vendorLifecycleInclude = {
  _count: {
    select: {
      expense_vendor: { where: retainedExpenseWhere },
      fuelTransaction_vendor: { where: retainedFuelWhere },
      maintenanceRecord_vendor: { where: retainedMaintenanceWhere },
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
        'active expenses or protected costs reference this vendor. Deactivate it to retain history.',
      ),
      dependency(
        row._count.fuelTransaction_vendor,
        ErrorCode.FUEL_PURCHASES_HISTORY,
        'active fuel purchases or protected fuel records reference this vendor. Deactivate it to retain history.',
      ),
      dependency(
        row._count.maintenanceRecord_vendor,
        ErrorCode.MAINTENANCE_RECORDS_HISTORY,
        'active maintenance records or protected service history reference this vendor. Deactivate it to retain history.',
      ),
    ),
    ...(row.status === VendorStatus.ACTIVE
      ? { deactivate: eligibility() }
      : { activate: eligibility() }),
  };
}
