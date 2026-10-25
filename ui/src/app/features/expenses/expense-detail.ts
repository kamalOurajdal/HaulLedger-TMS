import { ALLOCATION_OPTIONS } from '../../core/config/domain-metadata';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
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
import { AllocationMethod } from '../../core/models/models';
@Component({
  selector: 'app-expense-detail',
  imports: [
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
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  route = inject(ActivatedRoute);
  id = signal(this.route.snapshot.paramMap.get('id') || '');
  expense = computed(() => this.data.expenses().find((e) => e.id === this.id()));
  allocations = computed(() => this.data.allocations().filter((a) => a.expenseId === this.id()));
  loads = computed(() => this.data.tripLoads(this.expense()?.tripId || ''));
  method: AllocationMethod = 'ATTRIBUTABLE_MILES';
  methods = ALLOCATION_OPTIONS;
  allocated = computed(() =>
    this.expense()?.loadId
      ? this.expense()!.amount
      : this.allocations().reduce((n, a) => n + a.amount, 0),
  );
  manual: Record<string, number> = {};
  constructor() {
    this.route.paramMap.subscribe((p) => {
      this.id.set(p.get('id') || '');
      this.method = this.allocations()[0]?.method || 'NONE';
      this.manual = Object.fromEntries(this.allocations().map((a) => [a.loadId, a.amount]));
    });
  }
  fuel = computed(() => this.data.fuels().find((f) => f.expenseId === this.id()));
  maintenance = computed(() => this.data.maintenance().find((m) => m.expenseId === this.id()));
  async save() {
    if (
      await this.data.allocateExpense(
        this.id(),
        this.method,
        this.loads().map((l) => ({ loadId: l.id, amount: Number(this.manual[l.id]) || 0 })),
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
      await this.data.deleteExpense(this.id());
      this.a.notify('Expense deleted.');
    });
  }
  async approve() {
    await this.data.approveExpense(this.id());
    this.a.notify('Expense approved.');
  }
}
