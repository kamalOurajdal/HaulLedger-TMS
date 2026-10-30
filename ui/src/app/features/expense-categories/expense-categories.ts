import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import {
  Subject,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  shareReplay,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { LifecycleActionsService } from '../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../domain/models/lifecycle';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { resourceFilterState } from '../../shared/components/resource-filters/resource-filter-state';
import { SHARED } from '../../shared/components/ui';
import { requestState } from '../../shared/utils/request-state';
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
export class ExpenseCategories {
  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('expense-categories', record);
  }
  data = inject(ExpenseCategoriesService);
  resource = AppRessource.EXPENCE_CATEGORIES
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
  readonly resourceFilters = resourceFilterState(this.resource);
  private readonly filtersQuery = computed(() => ({ ...{}, ...this.resourceFilters.query() }));
  private readonly filters$ = toObservable(this.filtersQuery).pipe(
    debounceTime(350),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  readonly pageChanges = new Subject<{ page: number; pageSize: number }>();
  private readonly refreshChanges = toObservable(this.refreshTick);
  readonly listState = toSignal(
    combineLatest([this.filters$, this.companyChanges]).pipe(
      switchMap(([query]) =>
        combineLatest([
          this.pageChanges.pipe(startWith({ page: 1, pageSize: 10 })),
          this.refreshChanges,
        ]).pipe(switchMap(([page]) => requestState(this.data.list({ ...query, ...page })))),
      ),
    ),
  );
  readonly loading = computed(() => this.listState()?.loading ?? true);
  readonly error = computed(() => this.listState()?.error ?? '');
  readonly meta = computed(
    () => this.listState()?.value?.meta ?? { page: 1, pageSize: 10, total: 0, totalPages: 0 },
  );
  readonly financials = computed(() => this.listState()?.value?.financials ?? {});
  readonly readExpenseCategories = computed<ExpenseCategory[]>(
    () => this.listState()?.value?.data ?? [],
  );

  a = inject(ActionsService);
  visible = false;
  draft: CategoryDraft | undefined;
  commandError = '';
  ordered = computed(() => {
    const all = this.readExpenseCategories();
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
          sortOrder: Math.max(0, ...this.readExpenseCategories().map((c) => c.sortOrder)) + 1,
        };
    this.commandError = '';
    this.visible = true;
  }

  async move(c: ExpenseCategory, delta: number) {
    const siblings = this.readExpenseCategories()
      .filter((x) => x.parentId === c.parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const target = siblings[siblings.findIndex((x) => x.id === c.id) + delta];
    if (!target) return;
    await this.a.run(() =>
      this.data
        .reorder(
          this.readExpenseCategories().map((row) =>
            row.id === c.id ? target.id : row.id === target.id ? c.id : row.id,
          ),
        )
        .pipe(tap(() => this.refresh())),
    );
  }
}
