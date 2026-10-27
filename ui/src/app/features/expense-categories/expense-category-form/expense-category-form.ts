import { Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { ApiRecord } from '../../../data-access/http/api-types';
import { recordLabel } from '../../../shared/utils/view-rows';
import { CategoryDraft, ExpenseCategory } from '../expense-categories.models';
import { ExpenseCategoriesService } from '../expense-categories.service';

@Component({
  selector: 'app-expense-category-form',
  imports: [FormsModule, ButtonModule, InputTextModule],
  templateUrl: './expense-category-form.html',
})
export class ExpenseCategoryForm {
  readonly recordLabel = recordLabel;
  private readonly commandDestroy = inject(DestroyRef);
  private readonly dialogActions = inject(ActionsService);
  data = inject(ExpenseCategoriesService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  readonly financials = computed<Record<string, ApiRecord>>(() => ({}));
  readonly readExpenseCategories = input<ExpenseCategory[]>([]);

  draft = input.required<CategoryDraft>();
  saved = output<void>();
  cancelled = output<void>();
  error = signal('');
  saving = signal(false);
  systemKey() {
    return this.readExpenseCategories().find((category) => category.id === this.draft().id)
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
      this.readExpenseCategories().some(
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
      await firstValueFrom(
        this.data.saveCategory(input, id).pipe(takeUntilDestroyed(this.commandDestroy)),
      );
      this.saved.emit();
    } catch (error) {
      this.error.set((error as Error).message);
    } finally {
      this.saving.set(false);
    }
  }
}
