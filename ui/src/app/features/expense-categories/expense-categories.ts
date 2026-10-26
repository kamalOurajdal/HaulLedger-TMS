import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SHARED } from '../../shared/components/ui';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { ExpenseCategoriesService } from './expense-categories.service';
import { ExpenseCategoryForm } from './expense-category-form/expense-category-form';

import { DialogModule } from 'primeng/dialog';
import { ActionsService } from '../../core/services/actions.service';
import { CategoryDraft, ExpenseCategory } from './expense-categories.models';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: ExpenseCategoriesService }],
  selector: 'app-expense-categories',
  imports: [
    ExpenseCategoryForm,
    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    ...SHARED,
    DialogModule,
  ],
  templateUrl: './expense-categories.html',
})
export class ExpenseCategories {
  constructor() {
    if (!this.data.repository.list().length) void this.data.loadList({ pageSize: 100 });
  }
  data = inject(ExpenseCategoriesService);
  a = inject(ActionsService);
  visible = false;
  draft: CategoryDraft | undefined;
  error = '';
  ordered = computed(() => {
    const all = this.data.expenseCategories();
    const walk = (
      parent: string | undefined,
      depth: number,
    ): { category: ExpenseCategory; depth: number }[] =>
      all
        .filter((c) => (c.parentId ?? undefined) === parent)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .flatMap((c) => [{ category: c, depth }, ...walk(c.id, depth + 1)]);
    return walk(undefined, 0);
  });
  edit(c?: ExpenseCategory, parentId?: string) {
    this.draft = c
      ? { id: c.id, name: c.name, parentId: c.parentId, active: c.active, sortOrder: c.sortOrder }
      : {
          parentId: parentId || undefined,
          name: '',
          active: true,
          sortOrder: Math.max(0, ...this.data.expenseCategories().map((c) => c.sortOrder)) + 1,
        };
    this.error = '';
    this.visible = true;
  }

  async toggle(c: ExpenseCategory) {
    await this.a.run(() => this.data.saveCategory({ name: c.name, active: !c.active }, c.id));
  }
  async move(c: ExpenseCategory, delta: number) {
    const siblings = this.data
      .expenseCategories()
      .filter((x) => x.parentId === c.parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const target = siblings[siblings.findIndex((x) => x.id === c.id) + delta];
    if (!target) return;
    await this.a.run(() => this.data.swapCategories(c.id, target.id));
  }
}
