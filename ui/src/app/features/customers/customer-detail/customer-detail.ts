import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { TextareaModule } from 'primeng/textarea';
import { firstValueFrom, tap } from 'rxjs';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { DetailLoading } from '../../detail-loading';
import { DocumentsTable } from '../../documents/documents-table';
import { InvoicesTable } from '../../invoices/invoices-table';
import { LoadsTable } from '../../loads/loads-table';
import { PaymentsTable } from '../../payments/payments-table';
import { CustomersActions } from '../customers-actions';
import { Customer } from '../customers.models';
import { CustomersService } from '../customers.service';

@Component({
  providers: [CustomersActions],
  selector: 'app-customer-detail',
  imports: [
    PaymentsTable,
    LoadsTable,
    InvoicesTable,
    DocumentsTable,
    DetailLoading,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    TextareaModule,
    ...SHARED,
  ],
  templateUrl: './customer-detail.html',
})
export class CustomerDetail extends ResourceDetailBase<Customer, CustomersService> {
  readonly rowActions = inject(CustomersActions);
  readonly customersTableActions = this.rowActions.customersTableActions;

  private readonly commandDestroy = inject(DestroyRef);
  appResource = AppRessource;
  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly selectedTab = signal('Overview');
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

  readonly commands = inject(ActionsService);
}
