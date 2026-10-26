import { Injectable } from '@angular/core';
import { FeatureService } from '../../data-access/http/feature-service';
import type {
  AllocationMethod,
  CreateExpenseInput,
  Expense,
  UpdateExpenseInput,
} from './expenses.models';

@Injectable({ providedIn: 'root' })
export class ExpensesService extends FeatureService<Expense> {
  constructor() {
    super('expenses');
  }
  create(input: CreateExpenseInput) {
    return this.command<Expense>('POST', 'expenses', input);
  }
  update(id: string, input: UpdateExpenseInput) {
    return this.command<Expense>('PATCH', 'expenses/' + id, input);
  }
  addExpense(input: CreateExpenseInput) {
    return this.create(input);
  }
  allocateExpense(
    id: string,
    method: AllocationMethod,
    allocations?: { loadId: string; amount: string }[],
  ) {
    return this.command('POST', 'expenses/' + id + '/allocations', { method, allocations });
  }
  deleteExpense(id: string) {
    return this.command('DELETE', 'expenses/' + id);
  }
}
