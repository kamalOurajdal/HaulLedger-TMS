import { InputTextModule } from 'primeng/inputtext';
import { ButtonModule } from 'primeng/button';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Component, inject, computed, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SHARED } from '../../shared/components/ui';
import { DataTable, Column } from '../../shared/components/data-table';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
import { RelationshipStrip } from '../../shared/components/relationship-strip';
import {
  expenseColumns,
  fuelColumns,
  invoiceColumns,
  documentColumns,
} from '../../shared/components/domain-columns';
import { fuelRow, invoiceRow } from '../../shared/utils/view-rows';
import { DialogModule } from 'primeng/dialog';
import { ExpenseCategory, COMPANY_ID } from '../../core/models/models';
@Component({
  selector: 'app-expense-categories',
  imports: [CommonModule, FormsModule, ButtonModule, InputTextModule, ...SHARED, DialogModule],
  templateUrl: './expense-categories.html',
})
export class ExpenseCategories {
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  visible = false;
  draft: ExpenseCategory | undefined;
  error = '';
  ordered = computed(() => {
    const all = this.data.expenseCategories();
    const walk = (
      parent: string | undefined,
      depth: number,
    ): { category: ExpenseCategory; depth: number }[] =>
      all
        .filter((c) => c.parentId === parent)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .flatMap((c) => [{ category: c, depth }, ...walk(c.id, depth + 1)]);
    return walk(undefined, 0);
  });
  edit(c?: ExpenseCategory, parentId?: string) {
    this.draft = c
      ? { ...c }
      : {
          id: this.data.id('CAT'),
          companyId: this.data.company().id,
          parentId: parentId || undefined,
          name: '',
          isSystem: false,
          isActive: true,
          sortOrder: Math.max(0, ...this.data.expenseCategories().map((c) => c.sortOrder)) + 1,
        };
    this.error = '';
    this.visible = true;
  }
  async save() {
    if (!this.draft?.name.trim()) {
      this.error = 'Enter a category name.';
      return;
    }
    if (
      this.data
        .expenseCategories()
        .some(
          (c) =>
            c.id !== this.draft!.id &&
            c.parentId === this.draft!.parentId &&
            c.name.toLowerCase() === this.draft!.name.trim().toLowerCase(),
        )
    ) {
      this.error = 'A category with this name already exists here.';
      return;
    }
    const draft = { ...this.draft, name: this.draft.name.trim() };
    await this.a.run(async () => {
      await this.data.saveCategory(draft);
      this.visible = false;
      this.a.notify('Expense category saved.');
    });
  }
  async toggle(c: ExpenseCategory) {
    await this.a.run(() => this.data.saveCategory({ ...c, isActive: !c.isActive }));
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
