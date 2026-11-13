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
  // Preserve server ordering and keep children visible when their parent is on another page.
  ordered = computed(() => {
    const rows = this.rows();
    const byId = new Map(rows.map((category) => [category.id, category]));
    return rows.map((category) => {
      let parentId = category.parentId;
      let depth = 0;
      const seen = new Set([category.id]);
      while (parentId && !seen.has(parentId)) {
        seen.add(parentId);
        depth++;
        parentId = byId.get(parentId)?.parentId;
      }
      return { category, depth };
    });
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
