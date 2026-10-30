import { ErrorCode } from '../../common/domain/error-code.js';
import { retainedExpenseWhere } from './expenses.retention.js';
import { dependency, eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
export const categoryLifecycleInclude = {
  _count: {
    select: {
      expense_category: { where: retainedExpenseWhere },
      expenseCategory_parent: { where: { deletedAt: null } },
    },
  },
} satisfies Prisma.ExpenseCategoryInclude;
export function categoryLifecycle(
  row: Prisma.ExpenseCategoryGetPayload<{
    include: typeof categoryLifecycleInclude;
  }>,
) {
  const system = (row.isSystem || !!row.systemKey) && {
    code: ErrorCode.SYSTEM_CATEGORY,
    message: 'System-required categories cannot be removed or deactivated.',
  };
  return {
    delete: eligibility(
      system,
      dependency(
        row._count.expense_category,
        ErrorCode.EXPENSE_HISTORY,
        'active or protected expense(s) use this category. Deactivate it to preserve reporting.',
      ),
      dependency(
        row._count.expenseCategory_parent,
        ErrorCode.CHILD_CATEGORIES,
        'remaining child category/categories must be deleted or reassigned first. Inactive categories still retain their hierarchy.',
      ),
    ),
    ...(row.active
      ? { deactivate: eligibility(system) }
      : { activate: eligibility() }),
  };
}
