import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { CategoryDraft } from '../expense-categories.models';
import { ExpenseCategoriesService } from '../expense-categories.service';

@Component({
  selector: 'app-expense-category-form',
  imports: [FormsModule, ButtonModule, InputTextModule],
  templateUrl: './expense-category-form.html',
})
export class ExpenseCategoryForm {
  data = inject(ExpenseCategoriesService);
  draft = input.required<CategoryDraft>();
  saved = output<void>();
  cancelled = output<void>();
  error = signal('');
  saving = signal(false);
  systemKey() {
    return this.data.expenseCategories().find((category) => category.id === this.draft().id)
      ?.systemKey;
  }

  async save() {
    if (this.saving()) return;
    const draft = { ...this.draft(), name: this.draft().name.trim() };
    if (!draft.name) {
      this.error.set('Enter a category name.');
      return;
    }
    if (
      this.data
        .expenseCategories()
        .some(
          (category) =>
            category.id !== draft.id &&
            category.parentId === draft.parentId &&
            category.name.toLowerCase() === draft.name.toLowerCase(),
        )
    ) {
      this.error.set('A category with this name already exists here.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    try {
      const { id, ...input } = draft;
      await this.data.saveCategory(input, id);
      this.saved.emit();
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.saving.set(false);
    }
  }
}
