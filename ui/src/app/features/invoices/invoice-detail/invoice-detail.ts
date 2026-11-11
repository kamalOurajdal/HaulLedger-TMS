import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TooltipModule } from 'primeng/tooltip';
import {
  combineLatest,
  filter,
  firstValueFrom,
  of,
  startWith,
  Subject,
  switchMap,
  take,
  tap,
} from 'rxjs';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { ApiClient } from '../../../data-access/http/api-client';
import { RecordAction } from '../../../domain/models/record-state';
import { Column, DataTable, TableAction } from '../../../shared/components/data-table';
import { documentColumns } from '../../../shared/components/domain-columns';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { TableSort } from '../../../shared/components/table-sorting';
import { SHARED } from '../../../shared/components/ui';
import { HasAccessPipe } from '../../../shared/pipes/has-access.pipe';
import { createDetailTabState } from '../../../shared/utils/detail-tab-state';
import { recordLabel } from '../../../shared/utils/record-label';
import { requestState } from '../../../shared/utils/request-state';
import { DetailLoading } from '../../detail-loading';
import { DocumentRecord } from '../../documents/documents.models';
import { Payment } from '../../payments/payments.models';
import { PaymentsService } from '../../payments/payments.service';
import { Invoice, InvoiceLineItem, InvoiceStatus } from '../invoices.models';
import { InvoicesService } from '../invoices.service';

@Component({
  selector: 'app-invoice-detail',
  imports: [
    HasAccessPipe,
    TooltipModule,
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
  constructor() {
    super(AppRessource.INVOICES, inject(InvoicesService));
  }

  readonly recordLabel = recordLabel;
  private readonly commandDestroy = inject(DestroyRef);
  private paymentsService = inject(PaymentsService);
  readonly selectedTab = signal('Overview');
  private readonly selectedTab$ = toObservable(this.selectedTab);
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
  private readonly documentLoadId = computed(
    () =>
      this.documentLoads().find((load) => load.id === this.documentLoad())?.id ??
      this.documentLoads()[0]?.id ??
      '',
  );
  readonly documentsPageChanges = new Subject<number>();
  readonly documentsSort = signal<TableSort>({});
  readonly documentsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      toObservable(this.auth.company),
      toObservable(this.documentsSort),
      toObservable(this.documentLoadId),
    ]).pipe(
      switchMap(([, , , sort, loadId]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Documents'].includes(tab)),
          take(1),
          switchMap(() =>
            this.documentsPageChanges.pipe(
              startWith(1),
              switchMap((page) =>
                requestState(
                  loadId
                    ? this.data.documents(loadId, page, { ...sort })
                    : of({ data: [], meta: { page: 1, pageSize: 10, total: 0, totalPages: 0 } }),
                ),
              ),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  private readonly paymentsTab = createDetailTabState({
    tab: 'Payments',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.payments(id, page, { ...sort }),
  });
  readonly paymentsState = this.paymentsTab.state;
  readonly paymentsPageChanges = this.paymentsTab.pageChanges;
  readonly paymentsSort = this.paymentsTab.sort;
  readonly readDocuments = computed<DocumentRecord[]>(
    () => (this.documentsState()?.value?.data ?? []) as DocumentRecord[],
  );
  readonly readInvoiceLines = computed<InvoiceLineItem[]>(
    () => this.readDetail()?.invoiceLineItem_invoice ?? [],
  );
  readonly readPayments = computed<Payment[]>(
    () => (this.paymentsState()?.value?.data ?? []) as Payment[],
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
  payments = this.readPayments;
  documents = this.readDocuments;
  documentColumns = documentColumns;
  lineColumns: Column[] = [
    { field: 'loadId', idField: 'loadId', label: 'Load', type: 'link', route: '/loads' },
    { field: 'description', label: 'Description' },
    { field: 'quantity', label: 'Quantity', type: 'number' },
    { field: 'rate', label: 'Rate', type: 'money' },
    { field: 'amount', label: 'Amount', type: 'money' },
  ];
  paymentColumns: Column[] = [
    { field: 'paymentDate', label: 'Date', type: 'date' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'method', label: 'Method' },
    { field: 'referenceNumber', label: 'Reference' },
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
  private readonly actionRouter = inject(Router);
  private readonly actionApi = inject(ApiClient);

  readonly documentsTableActions: TableAction<DocumentRecord>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'Review',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.actionRouter.navigate(['/documents'], { queryParams: { documentId: row.id } }),
    },
    {
      icon: 'pi pi-check',
      tooltip: 'Mark verified',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      visible: (row) => row.status === 'UPLOADED',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.run(() =>
          this.commands.mutate(
            this.actionApi.patch(`documents/${row.id}`, { status: 'VERIFIED' }),
            'Document verified.',
          ),
        ),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.DOCUMENTS, row, row.fileName, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-inbox',
      tooltip: 'Archive',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.DOCUMENTS, row, row.fileName, RecordAction.ARCHIVE),
    },
  ];

  readonly invoicesTableActions: TableAction<Invoice>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/invoices', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'DRAFT',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Invoice', row.id),
    },
    {
      icon: 'pi pi-send',
      tooltip: 'Mark sent',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'DRAFT',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.confirmFor(AppRessource.INVOICES, 'Mark this invoice as sent?', () =>
          this.commands.mutate(
            this.actionApi.post(`invoices/${row.id}/send`, {}),
            'Invoice marked as sent.',
          ),
        ),
    },
    {
      icon: 'pi pi-dollar',
      tooltip: 'Record payment',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => !['DRAFT', 'PAID'].includes(row.status) && Number(row.balance) > 0,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.open('Record Payment', row.id, {
          invoiceId: row.id,
          amount: Number(row.balance),
        }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.INVOICES, row, row.invoiceNumber, RecordAction.DELETE),
    },
  ];

  readonly paymentsTableActions: TableAction<Payment>[] = [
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
