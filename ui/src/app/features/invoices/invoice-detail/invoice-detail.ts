import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { firstValueFrom, tap } from 'rxjs';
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
import { PaymentsService } from '../../payments/payments.service';
import { InvoicesActions } from '../invoices-actions';
import { Invoice, InvoiceLineItem, InvoiceStatus } from '../invoices.models';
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
    ...SHARED,
    DataTable,
    RelationshipStrip,
  ],
  templateUrl: './invoice-detail.html',
})
export class InvoiceDetail extends ResourceDetailBase<Invoice, InvoicesService> {
  readonly rowActions = inject(InvoicesActions);
  readonly invoicesTableActions = this.rowActions.invoicesTableActions;

  constructor() {
    super(AppRessource.INVOICES, inject(InvoicesService));
  }

  readonly recordLabel = recordLabel;
  private readonly commandDestroy = inject(DestroyRef);
  private paymentsService = inject(PaymentsService);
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
    { field: 'loadId', idField: 'loadId', label: 'Load', type: 'link', route: '/loads' },
    { field: 'description', label: 'Description' },
    { field: 'quantity', label: 'Quantity', type: 'number' },
    { field: 'rate', label: 'Rate', type: 'money' },
    { field: 'amount', label: 'Amount', type: 'money' },
  ];
  async send() {
    await this.a.run(async () => {
      await firstValueFrom(
        this.data.setInvoiceStatus(this.id(), InvoiceStatus.SENT).pipe(
          tap(() => this.refresh()),
          takeUntilDestroyed(this.commandDestroy),
        ),
      );
      this.a.notify('Invoice marked as sent. No message was sent.');
    });
  }
  markPaid() {
    this.a.confirm('Record the remaining balance as a payment?', async () => {
      if (
        await firstValueFrom(
          this.paymentsService
            .recordPayment(this.id(), {
              amount: this.readBalance().toFixed(2),
              method: 'OTHER',
              referenceNumber: 'Manual balance payment',
              paymentDate: new Date().toISOString(),
            })
            .pipe(
              tap(() => this.refresh()),
              takeUntilDestroyed(this.commandDestroy),
            ),
        )
      )
        this.a.notify('Invoice paid in full.');
    });
  }

  readonly commands = inject(ActionsService);
}
