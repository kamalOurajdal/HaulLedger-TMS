import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { TooltipModule } from 'primeng/tooltip';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { HasAccessPipe } from '../../shared/pipes/has-access.pipe';
import { ExpenseCategoriesActions } from './expense-categories-actions';
import { CategoryDraft, ExpenseCategory } from './expense-categories.models';
import { ExpenseCategoriesService } from './expense-categories.service';
import { ExpenseCategoryForm } from './expense-category-form/expense-category-form';

@Component({
  providers: [ExpenseCategoriesActions],
  selector: 'app-expense-categories',
  imports: [
    HasAccessPipe,
    TooltipModule,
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

  move(category: ExpenseCategory, delta: number) {
    return this.rowActions.moveCategory(category, delta, this.rows());
  }

  readonly commands = inject(ActionsService);

  readonly rowActions = inject(ExpenseCategoriesActions);
  readonly expenseCategoriesTableActions = this.rowActions.expenseCategoriesTableActions;
}
