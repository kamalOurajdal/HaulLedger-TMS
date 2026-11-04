import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../../core/config/domain-options';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { recordLabel } from '../../../shared/utils/record-label';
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
export class ExpenseDetail extends ResourceDetailBase<Expense, ExpensesService> {
  // Template compatibility
  readonly a = this.actionService;
  readonly id = this.recordId;
  readonly recordLabel = recordLabel;

  // Detail
  readonly expense = this.readDetail;

  // Relationships
  readonly readFuels = computed(() => this.expense()?.fuelTransaction_expense ?? []);

  readonly readMaintenance = computed(() =>
    this.expense()?.maintenanceRecord ? [this.expense()!.maintenanceRecord!] : [],
  );

  readonly fuel = computed(() => this.readFuels()[0]);

  readonly maintenance = computed(() => this.readMaintenance()[0]);

  constructor() {
    super(AppRessource.EXPENSES, inject(ExpensesService));
  }

  readExpenseAdjustment(expense: Expense) {
    return expense.driverExpenseAdjustment_expense?.find(
      (adjustment) => adjustment.type !== 'NONE',
    );
  }
}
