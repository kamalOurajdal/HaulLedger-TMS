import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { ExpensesActions } from './expenses-actions';
import { expensesTableColumns } from './expenses-table-columns';
import { Expense } from './expenses.models';
import { ExpensesService } from './expenses.service';

@Component({
  providers: [ExpensesActions],
  selector: 'app-expenses-table',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './expenses-table.html',
})
export class ExpensesTable extends ResourceTableBase<Expense> {
  readonly rowActions = inject(ExpensesActions);
  readonly expensesTableActions = this.rowActions.expensesTableActions;

  override readonly displayColumns = computed(
    () => expensesTableColumns[this.view()] ?? this.columns,
  );
  constructor() {
    super(AppRessource.EXPENSES, inject(ExpensesService));
  }

  readonly commands = inject(ActionsService);
}
