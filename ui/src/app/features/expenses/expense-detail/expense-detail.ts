import { MenuModule } from 'primeng/menu';
import { LifecycleActionsService } from '../../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../../domain/models/lifecycle';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { combineLatest, switchMap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { SHARED } from '../../../shared/components/ui';
import { requestState } from '../../../shared/utils/request-state';
import { expenseRow, recordLabel } from '../../../shared/utils/view-rows';
import { DetailLoading } from '../../detail-loading';
import { Expense } from '../expenses.models';
import { ExpensesService } from '../expenses.service';

@Component({
  selector: 'app-expense-detail',
  imports: [
    MenuModule,
    DetailLoading,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    RelationshipStrip,
  ],
  templateUrl: './expense-detail.html',
})
export class ExpenseDetail {
  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('expenses', record);
  }
  readonly recordLabel = recordLabel;
  number = Number;
  data = inject(ExpensesService);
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
  private readonly routeParams = toSignal(inject(ActivatedRoute).paramMap);
  readonly recordId = computed(() => this.routeParams()?.get('id') ?? '');
  readonly detailState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
    ]).pipe(switchMap(([id]) => requestState(this.data.get(id)))),
  );
  readonly readDetail = computed(() => this.detailState()?.value);
  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly loading = computed(() => this.detailState()?.loading ?? true);
  readonly error = computed(() => this.detailState()?.error ?? '');
  readonly readExpenses = computed<Expense[]>(() =>
    this.readDetail() ? [this.readDetail()!] : [],
  );
  readonly readFuels = computed(() => this.readDetail()?.fuelTransaction_expense ?? []);
  readonly readMaintenance = computed(() => this.readDetail()?.maintenanceRecord_expense ?? []);
  readExpenseAdjustment(expense: { id: string }) {
    return this.readExpenses()
      .find((e) => e.id === expense.id)
      ?.driverExpenseAdjustment_expense?.find((a) => a.type !== 'NONE');
  }

  a = inject(ActionsService);
  id = this.recordId;
  expense = computed(() =>
    this.readExpenses()
      .map(expenseRow)
      .find((e) => e.id === this.id()),
  );
  fuel = computed(() => this.readFuels().find((f) => f.expenseId === this.id()));
  maintenance = computed(() => this.readMaintenance().find((m) => m.expenseId === this.id()));
}
