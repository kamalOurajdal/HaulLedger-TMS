import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { CreateExpenseInput, Expense, UpdateExpenseInput } from './expenses.models';

@Injectable({ providedIn: 'root' })
export class ExpensesService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<Expense>> {
    return this.api.get<Page<Expense>>('expenses', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('expenses/stats', filters);
  }
  get(id: string): Observable<Expense> {
    return this.api.get<{ data: Expense }>('expenses/' + id).pipe(map((response) => response.data));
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

  delete(id: string) {
    return this.api.delete<Expense>(`expenses/${id}`);
  }

  removeAdjustment(id: string) {
    return this.api.delete<Expense>(`expenses/${id}/driver-adjustment`);
  }
}
