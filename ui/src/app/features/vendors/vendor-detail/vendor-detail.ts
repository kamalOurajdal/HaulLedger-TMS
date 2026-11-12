import { FormMode } from '../../../shared/forms/form-dialog-data';
import { VendorForm } from '../vendor-form/vendor-form';
import { ExpenseForm } from '../../expenses/expense-form/expense-form';
import { InvoiceEditor } from '../../invoices/invoice-editor/invoice-editor';
import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { TextareaModule } from 'primeng/textarea';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { DetailLoading } from '../../detail-loading';
import { DocumentsTable } from '../../documents/documents-table';
import { ExpensesTable } from '../../expenses/expenses-table';
import { FuelTable } from '../../fuel/fuel-table';
import { MaintenanceTable } from '../../maintenance/maintenance-table';
import { VendorsActions } from '../vendors-actions';
import { Vendor } from '../vendors.models';
import { VendorsService } from '../vendors.service';

@Component({
  providers: [VendorsActions],
  selector: 'app-vendor-detail',
  imports: [
    MaintenanceTable,
    FuelTable,
    ExpensesTable,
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
  templateUrl: './vendor-detail.html',
})
export class VendorDetail extends ResourceDetailBase<Vendor, VendorsService> {
  readonly InvoiceEditor = InvoiceEditor;
  readonly FormMode = FormMode;
  readonly ExpenseForm = ExpenseForm;
  readonly VendorForm = VendorForm;
  readonly rowActions = inject(VendorsActions);
  readonly vendorsTableActions = this.rowActions.vendorsTableActions;

  readonly financials = computed(() => this.readDetail()?.financials ?? {});
  readonly selectedTab = signal('Overview');
  readonly a = this.actionService;
  kind: 'customers' | 'vendors' = 'vendors';
  readonly id = this.recordId;
  entity = this.readDetail;
  name = computed(() => this.entity()?.name || '');
  notes = '';
  constructor() {
    super(AppRessource.VENDORS, inject(VendorsService));
    effect(() => {
      this.notes = this.entity()?.notes ?? '';
    });
  }
  finance = computed(() => this.financials() ?? {});
  tabs = ['Overview', 'Expenses', 'Fuel Transactions', 'Maintenance', 'Documents'];
  revenue = computed(() => Number(this.finance()['revenue'] ?? 0));
  spend = computed(() => Number(this.finance()['spend'] ?? 0));
  outstanding = computed(() => Number(this.finance()['outstanding'] ?? 0));
  details() {
    const e = this.entity();
    if (!e) return [];
    const fields = [
      ['Vendor type', e.type],
      ['Phone', e.phone],
      ['Email', e.email],
      ['Address', e.address],
      ['Notes', e.notes],
    ];
    return fields;
  }
  saveNotes() {
    return this.rowActions.saveNotes(this.id(), this.notes);
  }

  readonly commands = inject(ActionsService);
}
