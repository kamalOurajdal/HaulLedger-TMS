import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type { CategoryInput, ExpenseCategory } from './expense-categories.models';

@Injectable({ providedIn: 'root' })
export class ExpenseCategoriesService extends FeatureService<ExpenseCategory> {
  constructor() {
    super('expense-categories');
  }
  saveCategory(input: CategoryInput, id?: string) {
    return this.command(id ? 'PATCH' : 'POST', 'expense-categories' + (id ? '/' + id : ''), input);
  }
  async swapCategories(a: string, b: string) {
    const first = this.expenseCategories().find((c) => c.id === a),
      second = this.expenseCategories().find((c) => c.id === b);
    if (!first || !second) return;
    await this.command('POST', 'expense-categories/reorder', {
      categoryIds: this.expenseCategories().map((c) => (c.id === a ? b : c.id === b ? a : c.id)),
    });
  }
}
