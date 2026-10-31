import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { createDetailTabState } from '../../../shared/utils/detail-tab-state';
import { Customer } from '../customers.models';
import { MenuModule } from 'primeng/menu';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { TextareaModule } from 'primeng/textarea';
import { firstValueFrom, tap } from 'rxjs';
import { Column, DataTable } from '../../../shared/components/data-table';
import {
  documentColumns,
  invoiceColumns,
  loadColumns,
} from '../../../shared/components/domain-columns';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { SHARED } from '../../../shared/components/ui';
import { DetailLoading } from '../../detail-loading';
import { DocumentRecord } from '../../documents/documents.models';
import { Invoice } from '../../invoices/invoices.models';
import { Load } from '../../loads/loads.models';
import { Payment } from '../../payments/payments.models';
import { CustomersService } from '../customers.service';
import { AppRessource } from '../../../core/config/domain-options';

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
  ],
  templateUrl: './customer-detail.html',
})
export class CustomerDetail extends ResourceDetailBase<Customer, CustomersService> {
  private readonly commandDestroy = inject(DestroyRef);
  appResource = AppRessource;
  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly selectedTab = signal('Overview');

  private readonly documentsTab = createDetailTabState({
    tab: 'Documents',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.documents(id, page, { ...sort }),
  });
  readonly documentsState = this.documentsTab.state;
  readonly documentsPageChanges = this.documentsTab.pageChanges;
  readonly documentsSort = this.documentsTab.sort;

  // Loads tab
  private readonly loadsTab = createDetailTabState({
    tab: 'Loads',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.loads(id, page, { ...sort }),
  });
  readonly loadsState = this.loadsTab.state;
  readonly loadsPageChanges = this.loadsTab.pageChanges;
  readonly loadsSort = this.loadsTab.sort;

  // Invoices tab
  private readonly invoicesTab = createDetailTabState({
    tab: 'Invoices',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.invoices(id, page, { ...sort }),
  });
  readonly invoicesState = this.invoicesTab.state;
  readonly invoicesPageChanges = this.invoicesTab.pageChanges;
  readonly invoicesSort = this.invoicesTab.sort;

  // Payments tab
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
  readonly readInvoices = computed<Invoice[]>(
    () => (this.invoicesState()?.value?.data ?? []) as Invoice[],
  );
  readonly readLoads = computed<Load[]>(() => (this.loadsState()?.value?.data ?? []) as Load[]);
  readonly readPayments = computed<Payment[]>(
    () => (this.paymentsState()?.value?.data ?? []) as Payment[],
  );
  readonly a = this.actionService;
  kind: 'customers' | 'vendors' = 'customers';
  readonly id = this.recordId;
  entity = this.readDetail;
  name = computed(() => this.entity()?.name || '');
  notes = '';
  constructor() {
    super(AppRessource.CUSTOMERS, inject(CustomersService));
    effect(() => {
      this.notes = this.entity()?.notes ?? '';
    });
  }
  finance = computed(() => this.financials() ?? {});
  tabs = ['Overview', 'Loads', 'Invoices', 'Payments', 'Documents', 'Notes'];
  loads = computed(() => this.readLoads());
  invoices = computed(() => this.readInvoices());
  payments = computed(() => this.readPayments());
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
  loadColumns = loadColumns;
  paymentColumns: Column[] = [
    { field: 'paymentDate', label: 'Date', type: 'date' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'method', label: 'Method' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
}
