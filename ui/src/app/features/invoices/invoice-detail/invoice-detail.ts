import { DetailLoading } from '../../detail-loading';
import { TableSort } from '../../../shared/components/table-sorting';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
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
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { Column, DataTable } from '../../../shared/components/data-table';
import { documentColumns } from '../../../shared/components/domain-columns';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { SHARED } from '../../../shared/components/ui';
import { requestState } from '../../../shared/utils/request-state';
import { recordLabel } from '../../../shared/utils/view-rows';
import { DocumentRecord } from '../../documents/documents.models';
import { Payment } from '../../payments/payments.models';
import { PaymentsService } from '../../payments/payments.service';
import { Invoice, InvoiceLineItem, InvoiceStatus } from '../invoices.models';
import { InvoicesService } from '../invoices.service';

@Component({
  selector: 'app-invoice-detail',
  imports: [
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
export class InvoiceDetail {
  readonly recordLabel = recordLabel;
  private readonly commandDestroy = inject(DestroyRef);
  private paymentsService = inject(PaymentsService);
  data = inject(InvoicesService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  private readonly routeParams = toSignal(inject(ActivatedRoute).paramMap);
  readonly recordId = computed(() => this.routeParams()?.get('id') ?? '');
  readonly detailState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
    ]).pipe(switchMap(([id]) => requestState(this.data.get(id)))),
  );
  readonly readDetail = computed(() => this.detailState()?.value);
  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly loading = computed(() => this.detailState()?.loading ?? true);
  readonly error = computed(() => this.detailState()?.error ?? '');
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
      this.companyChanges,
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
  readonly paymentsPageChanges = new Subject<number>();
  readonly paymentsSort = signal<TableSort>({});
  readonly paymentsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.paymentsSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Payments'].includes(tab)),
          take(1),
          switchMap(() =>
            this.paymentsPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.payments(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly readDocuments = computed<DocumentRecord[]>(
    () => (this.documentsState()?.value?.data ?? []) as DocumentRecord[],
  );
  readonly readInvoiceLines = computed<InvoiceLineItem[]>(() =>
    this.readInvoices().flatMap((row) => row.invoiceLineItem_invoice ?? []),
  );
  readonly readInvoices = computed<Invoice[]>(() =>
    this.readDetail() ? [this.readDetail()!] : [],
  );
  readonly readPayments = computed<Payment[]>(
    () => (this.paymentsState()?.value?.data ?? []) as Payment[],
  );
  readBalance(id: string) {
    return Number(this.readInvoices().find((i) => i['id'] === id)?.['balance'] ?? 0);
  }
  readPaidAmount(id: string) {
    return Number(this.readInvoices().find((i) => i['id'] === id)?.['paidAmount'] ?? 0);
  }

  a = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  id = computed(() => this.params()?.get('id') || '');
  invoice = this.readDetail;
  lines = computed(() => this.readInvoiceLines().filter((l) => l.invoiceId === this.id()));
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
    { field: 'deletedAt', label: 'Reversed', type: 'date' },
  ];
  voidInvoice() {
    this.a.confirm(
      'Void this invoice? Its loads will become available for invoicing again.',
      async () => {
        await firstValueFrom(
          this.data.setInvoiceStatus(this.id(), InvoiceStatus.VOID).pipe(
            tap(() => this.refresh()),
            takeUntilDestroyed(this.commandDestroy),
          ),
        );
        this.a.notify('Invoice voided.');
      },
    );
  }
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
              amount: this.readBalance(this.id()).toFixed(2),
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
}
