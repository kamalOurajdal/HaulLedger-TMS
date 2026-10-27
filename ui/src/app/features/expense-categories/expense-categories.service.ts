import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiClient, Page } from '../../data-access/http/api-client';
import { ApiRecord } from '../../data-access/http/api-types';
import { CategoryInput, ExpenseCategory } from './expense-categories.models';

@Injectable({ providedIn: 'root' })
export class ExpenseCategoriesService {
  private readonly api = inject(ApiClient);
  list(query: Record<string, unknown> = {}): Observable<Page<ExpenseCategory>> {
    return this.api.get<Page<ExpenseCategory>>('workspace/expense-categories', query);
  }
  stats(query: Record<string, unknown> = {}): Observable<Record<string, number>> {
    const { page, pageSize, ...filters } = query;
    return this.api.get<Record<string, number>>('workspace/expense-categories/stats', filters);
  }
  get(id: string): Observable<ExpenseCategory & { financials: Record<string, ApiRecord> }> {
    return this.api
      .get<{ data: ExpenseCategory; financials: Record<string, ApiRecord> }>(
        'workspace/expense-categories/' + id,
      )
      .pipe(map((response) => ({ ...response.data, financials: response.financials })));
  }

  saveCategory(input: CategoryInput, id?: string) {
    return id
      ? this.api.patch<ExpenseCategory>('expense-categories/' + id, input)
      : this.api.post<ExpenseCategory>('expense-categories', input);
  }
  reorder(categoryIds: string[]) {
    return this.api.post<ExpenseCategory[]>('expense-categories/reorder', { categoryIds });
  }
}
