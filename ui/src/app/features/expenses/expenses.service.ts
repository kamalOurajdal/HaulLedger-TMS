import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import {
  AllocationMethod,
  CreateExpenseInput,
  Expense,
  UpdateExpenseInput,
} from './expenses.models';

@Injectable({ providedIn: 'root' })
export class ExpensesService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<Expense>> {
    return this.api.get<Page<Expense>>('workspace/expenses', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('workspace/expenses/stats', filters);
  }
  get(id: string): Observable<Expense & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: Expense; financials: Record<string, ApiRecord> }>('workspace/expenses/' + id)
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }

  create(input: CreateExpenseInput) {
    return this.api.post<Expense>('expenses', input);
  }
  update(id: string, input: UpdateExpenseInput) {
    return this.api.patch<Expense>('expenses/' + id, input);
  }
  addExpense(input: CreateExpenseInput) {
    return this.create(input);
  }
  allocateExpense(
    id: string,
    method: AllocationMethod,
    allocations?: { loadId: string; amount: string }[],
  ) {
    return this.api.post<Expense>('expenses/' + id + '/allocations', { method, allocations });
  }
  deleteExpense(id: string) {
    return this.api.delete<Expense>('expenses/' + id);
  }
}
