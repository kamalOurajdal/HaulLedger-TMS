import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { TooltipModule } from 'primeng/tooltip';
import { tap } from 'rxjs';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { TableAction } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { HasAccessPipe } from '../../shared/pipes/has-access.pipe';
import { CategoryDraft, ExpenseCategory } from './expense-categories.models';
import { ExpenseCategoriesService } from './expense-categories.service';
import { ExpenseCategoryForm } from './expense-category-form/expense-category-form';

@Component({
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

  readonly commands = inject(ActionsService);

  readonly expenseCategoriesTableActions: TableAction<ExpenseCategory>[] = [
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.EXPENCE_CATEGORIES, row, row.name, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.EXPENCE_CATEGORIES,
          row,
          row.name,
          RecordAction.DEACTIVATE,
        ),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.EXPENCE_CATEGORIES,
          row,
          row.name,
          RecordAction.ACTIVATE,
        ),
    },
  ];
}
