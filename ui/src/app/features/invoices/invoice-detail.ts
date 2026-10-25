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
import { toSignal } from '@angular/core/rxjs-interop';
@Component({
  selector: 'app-invoice-detail',
  imports: [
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
export class InvoiceDetail {
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  id = computed(() => this.params()?.get('id') || '');
  invoice = computed(() => this.data.invoices().find((i) => i.id === this.id()));
  lines = computed(() => this.data.invoiceLines().filter((l) => l.invoiceId === this.id()));
  payments = computed(() => this.data.payments().filter((p) => p.invoiceId === this.id()));
  documents = computed(() =>
    this.data
      .documents()
      .filter(
        (d) =>
          d.invoiceId === this.id() || this.lines().some((l) => l.loadId && l.loadId === d.loadId),
      ),
  );
  documentColumns = documentColumns;
  lineColumns: Column[] = [
    { field: 'load', idField: 'loadId', label: 'Load', type: 'link', route: '/loads' },
    { field: 'description', label: 'Description' },
    { field: 'quantity', label: 'Quantity', type: 'number' },
    { field: 'rate', label: 'Rate', type: 'money' },
    { field: 'amount', label: 'Amount', type: 'money' },
  ];
  paymentColumns: Column[] = [
    { field: 'paymentDate', label: 'Date', type: 'date' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'paymentMethod', label: 'Method' },
    { field: 'referenceNumber', label: 'Reference' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  voidInvoice() {
    this.a.confirm(
      'Void this invoice? Its loads will become available for invoicing again.',
      async () => {
        await this.data.setInvoiceStatus(this.id(), 'VOID');
        this.a.notify('Invoice voided.');
      },
    );
  }
  async send() {
    await this.a.run(async () => {
      await this.data.setInvoiceStatus(this.id(), 'SENT');
      this.a.notify('Invoice marked as sent. No message was sent.');
    });
  }
  markPaid() {
    this.a.confirm('Record the remaining balance as a payment?', async () => {
      if (
        await this.data.recordPayment(
          this.id(),
          this.data.balance(this.id()),
          'Other',
          0,
          'Manual balance payment',
        )
      )
        this.a.notify('Invoice paid in full.');
    });
  }
}
