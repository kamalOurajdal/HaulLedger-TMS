import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { Column, DataTable, TableAction } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { recordLabel } from '../../shared/utils/record-label';
import { Payment } from './payments.models';
import { PaymentsService } from './payments.service';

@Component({
  selector: 'app-payments',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './payments.html',
})
export class Payments extends ResourcePageBase<
  Payment,
  ObservableValue<ReturnType<PaymentsService['stats']>>
> {
  constructor() {
    super(AppRessource.PAYMENTS, inject(PaymentsService));
  }

  readonly recordLabel = recordLabel;
  readonly displayRows = computed(() =>
    this.rows().map((p) => ({
      ...p,
      customer: this.recordLabel(p.customer),
      invoice: this.recordLabel(p.invoice),
    })),
  );

  override readonly columns: Column[] = [
    { field: 'invoice', label: 'Invoice' },
    { field: 'customer', label: 'Customer' },
    { field: 'paymentDate', label: 'Date', type: 'date' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'method', label: 'Method' },
    { field: 'referenceNumber', label: 'Reference' },
  ];

  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  readonly paymentsTableActions: TableAction<Omit<Payment, 'customer' | 'invoice'>>[] = [
    {
      icon: 'pi pi-user',
      tooltip: 'View customer',
      visible: (row) => !!row.customerId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/customers', row.customerId]),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.PAYMENTS, row, 'Payment', RecordAction.DELETE),
    },
  ];
}
