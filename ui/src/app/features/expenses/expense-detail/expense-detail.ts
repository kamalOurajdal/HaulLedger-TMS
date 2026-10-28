import { DetailLoading } from '../../detail-loading';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { combineLatest, firstValueFrom, switchMap, tap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ALLOCATION_OPTIONS } from '../../../core/config/domain-metadata';
import { ActionsService } from '../../../core/services/actions.service';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { SHARED } from '../../../shared/components/ui';
import { requestState } from '../../../shared/utils/request-state';
import { expenseRow, recordLabel } from '../../../shared/utils/view-rows';
import { AllocationMethod, Expense, ExpenseAllocation } from '../expenses.models';
import { ExpensesService } from '../expenses.service';

@Component({
  selector: 'app-expense-detail',
  imports: [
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
  readonly recordLabel = recordLabel;
  private readonly commandDestroy = inject(DestroyRef);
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
  readonly readAllocations = computed<ExpenseAllocation[]>(() =>
    this.readExpenses().flatMap((row) => row.expenseAllocation_expense ?? []),
  );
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
  route = inject(ActivatedRoute);
  id = signal(this.route.snapshot.paramMap.get('id') || '');
  expense = computed(() =>
    this.readExpenses()
      .map(expenseRow)
      .find((e) => e.id === this.id()),
  );
  allocations = computed(() => this.readAllocations().filter((a) => a.expenseId === this.id()));
  loads = computed(
    () =>
      this.readDetail()?.trip?.tripLoad_trip?.flatMap((link) => (link.load ? [link.load] : [])) ??
      [],
  );
  method: AllocationMethod = 'ATTRIBUTABLE_MILES';
  methods = ALLOCATION_OPTIONS;
  allocated = computed(() =>
    this.expense()?.loadId
      ? Number(this.expense()!.amount)
      : this.allocations().reduce((n, a) => n + Number(a.amount), 0),
  );
  manual: Record<string, number> = {};
  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((p) => {
      this.id.set(p.get('id') || '');
      this.method = this.allocations()[0]?.method || 'NONE';
      this.manual = Object.fromEntries(this.allocations().map((a) => [a.loadId, Number(a.amount)]));
    });
  }
  fuel = computed(() => this.readFuels().find((f) => f.expenseId === this.id()));
  maintenance = computed(() => this.readMaintenance().find((m) => m.expenseId === this.id()));
  async save() {
    if (
      await firstValueFrom(
        this.data
          .allocateExpense(
            this.id(),
            this.method,
            this.loads().map((l) => ({
              loadId: l.id,
              amount: (Number(this.manual[l.id]) || 0).toFixed(2),
            })),
          )
          .pipe(
            tap(() => this.refresh()),
            takeUntilDestroyed(this.commandDestroy),
          ),
      )
    )
      this.a.notify('Expense allocation updated.');
    else
      this.a.notify(
        'Manual allocations must be nonnegative and not exceed the expense amount.',
        'Check allocation',
        'warn',
      );
  }
  total() {
    return this.loads().reduce((s, l) => s + (Number(this.manual[l.id]) || 0), 0);
  }
  removeExpense() {
    this.a.confirm('Delete this expense?', async () => {
      await firstValueFrom(
        this.data.deleteExpense(this.id()).pipe(
          tap(() => this.refresh()),
          takeUntilDestroyed(this.commandDestroy),
        ),
      );
      this.a.notify('Expense deleted.');
    });
  }
}
