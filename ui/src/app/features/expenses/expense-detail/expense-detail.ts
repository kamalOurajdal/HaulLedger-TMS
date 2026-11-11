import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TooltipModule } from 'primeng/tooltip';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { RecordAction } from '../../../domain/models/record-state';
import { TableAction } from '../../../shared/components/data-table';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { HasAccessPipe } from '../../../shared/pipes/has-access.pipe';
import { recordLabel } from '../../../shared/utils/record-label';
import { DetailLoading } from '../../detail-loading';
import { Expense } from '../expenses.models';
import { ExpensesService } from '../expenses.service';

@Component({
  selector: 'app-expense-detail',
  imports: [
    HasAccessPipe,
    TooltipModule,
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

  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  readonly expensesTableActions: TableAction<Expense>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/expenses', row.id]),
    },
    {
      icon: 'pi pi-wrench',
      tooltip: 'Manage maintenance expenses',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => !!row.maintenanceRecordId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Maintenance', row.maintenanceRecordId!),
    },
    {
      icon: 'pi pi-upload',
      tooltip: 'Upload document',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.uploadDocument(),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.EXPENSES, row, 'Expense', RecordAction.DELETE),
    },
    {
      icon: 'pi pi-minus-circle',
      tooltip: 'Remove driver adjustment',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.EXPENSES,
          row,
          'Expense',
          RecordAction.REMOVE_ADJUSTMENT,
        ),
    },
  ];
}
