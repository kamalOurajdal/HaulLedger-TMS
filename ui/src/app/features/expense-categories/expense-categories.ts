import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { tap } from 'rxjs';
import { LifecycleActionsService } from '../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../domain/models/lifecycle';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { CategoryDraft, ExpenseCategory } from './expense-categories.models';
import { ExpenseCategoriesService } from './expense-categories.service';
import { ExpenseCategoryForm } from './expense-category-form/expense-category-form';
import { AppRessource } from '../../core/config/domain-options';

@Component({
  selector: 'app-expense-categories',
  imports: [
    MenuModule,
    RemotePageState,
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
export class ExpenseCategories extends ResourcePageBase<
  ExpenseCategory,
  ObservableValue<ReturnType<ExpenseCategoriesService['stats']>>
> {
  constructor() {
    super(AppRessource.EXPENCE_CATEGORIES, inject(ExpenseCategoriesService), { loadStats: false });
  }

  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('expense-categories', record);
  }
  data = inject(ExpenseCategoriesService);
  visible = false;
  draft: CategoryDraft | undefined;
  commandError = '';
  ordered = computed(() => {
    const all = this.rows();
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
          sortOrder: Math.max(0, ...this.rows().map((c) => c.sortOrder)) + 1,
        };
    this.commandError = '';
    this.visible = true;
  }

  async move(c: ExpenseCategory, delta: number) {
    const siblings = this.rows()
      .filter((x) => x.parentId === c.parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const target = siblings[siblings.findIndex((x) => x.id === c.id) + delta];
    if (!target) return;
    await this.actionsService.run(() =>
      this.data
        .reorder(
          this.rows().map((row) =>
            row.id === c.id ? target.id : row.id === target.id ? c.id : row.id,
          ),
        )
        .pipe(tap(() => this.refresh())),
    );
  }
}
