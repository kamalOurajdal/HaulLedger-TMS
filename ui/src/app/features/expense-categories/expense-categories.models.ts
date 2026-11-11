import type { RecordState } from '../../domain/models/record-state';
import type { Expense } from '../expenses/expenses.models';
/** JSON record returned by the API. Decimal and date values remain strings. */
export interface ExpenseCategory extends RecordState {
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
