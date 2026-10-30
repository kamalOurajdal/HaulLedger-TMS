import type { LifecycleRecord } from '../../domain/models/lifecycle';
import type { Expense } from '../expenses/expenses.models';
/** JSON record returned by the API. Decimal and date values remain strings. */
export interface ExpenseCategory extends LifecycleRecord {
  id: string;
  companyId: string;
  name: string;
  systemKey?: string | null;
  isSystem: boolean;
  active: boolean;
  sortOrder: number;
  parentId?: string | null;
  parent?: ExpenseCategory | null;
  createdAt: string;
  updatedAt: string;
  expenseCategory_parent?: ExpenseCategory[];
  expense_category?: Expense[];
}

export interface CategoryInput {
  name: string;
  parentId?: string | null;
  active?: boolean;
  sortOrder?: number;
}
export type CategoryDraft = CategoryInput & { id?: string };
