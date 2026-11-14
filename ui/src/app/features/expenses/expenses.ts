import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ResourceStatisticsBase } from '../../shared/components/base/resource-statistics.base';
import { SHARED } from '../../shared/components/ui';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { ExpenseForm } from './expense-form/expense-form';
import { ExpensesService } from './expenses.service';

import { ObservableValue } from '../../shared/components/base/resource-page.base';
import { ExpensesTable } from './expenses-table';
@Component({
  selector: 'app-expenses',
  imports: [
    ExpensesTable,

    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
  ],
  templateUrl: './expenses.html',
})
export class Expenses extends ResourceStatisticsBase<
  ObservableValue<ReturnType<ExpensesService['stats']>>
> {
  readonly ExpenseForm = ExpenseForm;
  readonly FormMode = FormMode;
  constructor() {
    super(AppRessource.EXPENSES, inject(ExpensesService));
  }
}
