import { MenuModule } from 'primeng/menu';
import { LifecycleActionsService } from '../../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../../domain/models/lifecycle';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { TextareaModule } from 'primeng/textarea';
import {
  combineLatest,
  filter,
  firstValueFrom,
  startWith,
  Subject,
  switchMap,
  take,
  tap,
} from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { Column, DataTable } from '../../../shared/components/data-table';
import { documentColumns, invoiceColumns } from '../../../shared/components/domain-columns';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { TableSort } from '../../../shared/components/table-sorting';
import { SHARED } from '../../../shared/components/ui';
import { requestState } from '../../../shared/utils/request-state';
import { invoiceRow } from '../../../shared/utils/view-rows';
import { DetailLoading } from '../../detail-loading';
import { DocumentRecord } from '../../documents/documents.models';
import { Invoice } from '../../invoices/invoices.models';
import { LoadTable } from '../../loads/load-table/load-table';
import { Load } from '../../loads/loads.models';
import { Payment } from '../../payments/payments.models';
import { CustomersService } from '../customers.service';

@Component({
  selector: 'app-customer-detail',
  imports: [
    MenuModule,
    DetailLoading,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    TextareaModule,
    ...SHARED,
    DataTable,
    LoadTable,
  ],
  templateUrl: './customer-detail.html',
})
export class CustomerDetail {
  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('customers', record);
  }
  private readonly commandDestroy = inject(DestroyRef);
  data = inject(CustomersService);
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
  readonly documentsPageChanges = new Subject<number>();
  readonly documentsSort = signal<TableSort>({});
  readonly documentsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.documentsSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Documents'].includes(tab)),
          take(1),
          switchMap(() =>
            this.documentsPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.documents(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly loadsPageChanges = new Subject<number>();
  readonly loadsSort = signal<TableSort>({});
  readonly loadsState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.loadsSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Loads'].includes(tab)),
          take(1),
          switchMap(() =>
            this.loadsPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.loads(id, page, { ...sort }))),
            ),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly invoicesPageChanges = new Subject<number>();
  readonly invoicesSort = signal<TableSort>({});
  readonly invoicesState = toSignal(
    combineLatest([
      toObservable(this.recordId),
      toObservable(this.refreshTick),
      this.companyChanges,
      toObservable(this.invoicesSort),
    ]).pipe(
      switchMap(([id, , , sort]) =>
        this.selectedTab$.pipe(
          filter((tab) => ['Invoices'].includes(tab)),
          take(1),
          switchMap(() =>
            this.invoicesPageChanges.pipe(
              startWith(1),
              switchMap((page) => requestState(this.data.invoices(id, page, { ...sort }))),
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
  readonly readInvoices = computed<Invoice[]>(
    () => (this.invoicesState()?.value?.data ?? []) as Invoice[],
  );
  readonly readLoads = computed<Load[]>(() => (this.loadsState()?.value?.data ?? []) as Load[]);
  readonly readPayments = computed<Payment[]>(
    () => (this.paymentsState()?.value?.data ?? []) as Payment[],
  );

  a = inject(ActionsService);
  route = inject(ActivatedRoute);
  params = toSignal(this.route.paramMap);
  kind: 'customers' | 'vendors' = 'customers';
  id = computed(() => this.params()?.get('id') || '');
  entity = this.readDetail;
  name = computed(() => this.entity()?.name || '');
  notes = '';
  constructor() {
    effect(() => {
      this.notes = this.entity()?.notes ?? '';
    });
  }
  finance = computed(
    () =>
      this.financials()[(this.kind === 'customers' ? 'customer:' : 'vendor:') + this.id()] ?? {},
  );
  tabs = ['Overview', 'Loads', 'Invoices', 'Payments', 'Documents', 'Notes'];
  loads = computed(() =>
    this.readLoads().filter((l) =>
      this.kind === 'customers' ? l.customerId === this.id() : false,
    ),
  );
  invoices = computed(() =>
    this.readInvoices()
      .filter((i) => i.customerId === this.id())
      .map((i) => invoiceRow(i)),
  );
  payments = computed(() =>
    this.readPayments()
      .filter((p) => p.customerId === this.id())
      .map((p) => ({ ...p, status: p.reversedAt ? 'REVERSED' : 'COMPLETED' })),
  );
  documents = computed(() => this.readDocuments());
  averageRate = computed(() => Number(this.finance()['averageRate'] ?? 0));
  revenue = computed(() => Number(this.finance()['revenue'] ?? 0));
  spend = computed(() => Number(this.finance()['spend'] ?? 0));
  outstanding = computed(() => Number(this.finance()['outstanding'] ?? 0));
  details() {
    const e = this.entity();
    if (!e) return [];
    const fields = [
      ['Customer type', e.type],
      ['MC / USDOT', (e.mcNumber ?? '') + ' / ' + (e.dotNumber ?? '')],
      ['Contact', e.contactName],
      ['Phone', e.phone],
      ['Billing email', e.email],
      ['Billing address', e.billingAddress],
      ['Payment terms', e.paymentTermsDays + ' days'],
      ['Credit limit', '$' + Number(e.creditLimit ?? 0).toLocaleString('en-US')],
    ];
    return fields;
  }
  async saveNotes() {
    await this.a.run(async () => {
      await firstValueFrom(
        this.data.saveCustomerNotes(this.id(), this.notes).pipe(
          tap(() => this.refresh()),
          takeUntilDestroyed(this.commandDestroy),
        ),
      );
      this.a.notify('Customer notes saved.');
    });
  }
  invoiceColumns = invoiceColumns;
  documentColumns = documentColumns;
  paymentColumns: Column[] = [
    { field: 'paymentDate', label: 'Date', type: 'date' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'method', label: 'Method' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
}
