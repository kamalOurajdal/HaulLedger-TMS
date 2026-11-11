import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { Column, DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { recordLabel } from '../../shared/utils/record-label';
import { PaymentsActions } from './payments-actions';
import { paymentsTableColumns } from './payments-table-columns';
import { Payment } from './payments.models';
import { PaymentsService } from './payments.service';

@Component({
  providers: [PaymentsActions],
  selector: 'app-payments-table',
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
  templateUrl: './payments-table.html',
})
export class PaymentsTable extends ResourceTableBase<Payment> {
  readonly rowActions = inject(PaymentsActions);
  readonly paymentsTableActions = this.rowActions.paymentsTableActions;

  override readonly displayColumns = computed(
    () => paymentsTableColumns[this.view()] ?? this.columns,
  );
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
}
