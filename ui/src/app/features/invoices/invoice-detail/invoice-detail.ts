import { FormMode } from '../../../shared/forms/form-dialog-data';
import { PaymentForm } from '../../payments/payment-form/payment-form';
import { InvoiceEditor } from '../invoice-editor/invoice-editor';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SelectModule } from 'primeng/select';
import { ButtonModule } from 'primeng/button';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { Column, DataTable } from '../../../shared/components/data-table';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { recordLabel } from '../../../shared/utils/record-label';
import { DetailLoading } from '../../detail-loading';
import { DocumentsTable } from '../../documents/documents-table';
import { PaymentsTable } from '../../payments/payments-table';
import { InvoicesActions } from '../invoices-actions';
import { Invoice, InvoiceLineItem } from '../invoices.models';
import { InvoicesService } from '../invoices.service';

@Component({
  providers: [InvoicesActions],
  selector: 'app-invoice-detail',
  imports: [
    PaymentsTable,
    DocumentsTable,
    DetailLoading,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    SelectModule,
    ...SHARED,
    DataTable,
    RelationshipStrip,
  ],
  templateUrl: './invoice-detail.html',
})
export class InvoiceDetail extends ResourceDetailBase<Invoice, InvoicesService> {
  readonly InvoiceEditor = InvoiceEditor;
  readonly FormMode = FormMode;
  readonly PaymentForm = PaymentForm;
  readonly rowActions = inject(InvoicesActions);
  readonly invoicesTableActions = this.rowActions.invoicesTableActions;

  constructor() {
    super(AppRessource.INVOICES, inject(InvoicesService));
  }

  readonly recordLabel = recordLabel;
  readonly selectedTab = signal('Overview');
  readonly documentLoad = signal('');
  readonly documentLoads = computed(() => [
    ...new Map(
      (this.readDetail()?.invoiceLineItem_invoice ?? []).flatMap((line) =>
        line.loadId
          ? [
              [
                line.loadId,
                { id: line.loadId, label: line.load?.loadNumber ?? line.loadId },
              ] as const,
            ]
          : [],
      ),
    ).values(),
  ]);
  readonly documentLoadId = computed(
    () =>
      this.documentLoads().find((load) => load.id === this.documentLoad())?.id ??
      this.documentLoads()[0]?.id ??
      '',
  );
  readonly readInvoiceLines = computed<InvoiceLineItem[]>(
    () => this.readDetail()?.invoiceLineItem_invoice ?? [],
  );
  readBalance() {
    return Number(this.readDetail()?.balance ?? 0);
  }
  readPaidAmount() {
    return Number(this.readDetail()?.paidAmount ?? 0);
  }
  readonly a = this.actionService;
  readonly id = this.recordId;
  invoice = this.readDetail;
  lines = this.readInvoiceLines;
  lineColumns: Column[] = [
    { field: 'load.loadNumber', idField: 'loadId', label: 'Load', type: 'link', route: '/loads' },
    { field: 'description', label: 'Description' },
    { field: 'quantity', label: 'Quantity', type: 'number' },
    { field: 'rate', label: 'Rate', type: 'money' },
    { field: 'amount', label: 'Amount', type: 'money' },
  ];
  send() {
    const invoice = this.invoice();
    if (invoice) this.rowActions.sendInvoice(invoice);
  }
  markPaid() {
    const invoice = this.invoice();
    if (invoice) this.rowActions.payInvoice(invoice);
  }

  readonly commands = inject(ActionsService);
}
