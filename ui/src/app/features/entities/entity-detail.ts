import { TabsModule } from 'primeng/tabs';
import { ButtonModule } from 'primeng/button';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Component, inject, computed, effect } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { SHARED } from '../../shared/components/ui';
import { DataTable, Column } from '../../shared/components/data-table';
import { LoadTable } from '../../shared/components/load-table';
import {
  tripColumns,
  expenseColumns,
  fuelColumns,
  invoiceColumns,
  documentColumns,
  maintenanceColumns,
} from '../../shared/components/domain-columns';
import { tripRow, fuelRow, invoiceRow, maintenanceRow } from '../../shared/utils/view-rows';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
import { TextareaModule } from 'primeng/textarea';
@Component({
  selector: 'app-entity-detail',
  imports: [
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
  templateUrl: './entity-detail.html',
})
export class EntityDetail {
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  route = inject(ActivatedRoute);
  params = toSignal(this.route.paramMap);
  kind = this.route.snapshot.data['kind'] as 'customers' | 'vendors';
  id = computed(() => this.params()?.get('id') || '');
  entity = computed<any>(() =>
    this.kind === 'customers'
      ? this.data.customers().find((x) => x.id === this.id())
      : this.data.vendors().find((x) => x.id === this.id()),
  );
  name = computed(() => this.entity()?.name || '');
  notes = '';
  constructor() {
    effect(() => {
      this.notes = this.entity()?.notes ?? '';
    });
  }
  finance = computed(
    () =>
      this.data.repository.financials()[
        (this.kind === 'customers' ? 'customer:' : 'vendor:') + this.id()
      ] ?? {},
  );
  tabs =
    this.kind === 'customers'
      ? ['Overview', 'Loads', 'Invoices', 'Payments', 'Documents', 'Notes']
      : ['Overview', 'Expenses', 'Fuel Transactions', 'Maintenance', 'Documents'];
  loads = computed(() =>
    this.data
      .loadRows()
      .filter((l) => (this.kind === 'customers' ? l.customerId === this.id() : false)),
  );
  trips = computed(() =>
    this.data
      .trips()
      .filter((t) => t.driverId === this.id())
      .map((t) => tripRow(this.data, t)),
  );
  expenses = computed(() => this.data.expenses().filter((e) => e.vendorId === this.id()));
  fuel = computed(() =>
    this.data
      .fuels()
      .filter((f) => f.vendorId === this.id())
      .map((f) => fuelRow(this.data, f)),
  );
  invoices = computed(() =>
    this.data
      .invoices()
      .filter((i) => i.customerId === this.id())
      .map((i) => invoiceRow(this.data, i)),
  );
  payments = computed(() =>
    this.data.payments().filter((p) => this.invoices().some((i) => i.id === p.invoiceId)),
  );
  maintenance = computed(() =>
    this.data
      .maintenance()
      .filter((m) => m.vendorId === this.id())
      .map((m) => maintenanceRow(this.data, m)),
  );
  documents = computed(() =>
    this.data
      .documents()
      .filter((d) =>
        this.kind === 'customers' ? d.customerId === this.id() : d.vendorId === this.id(),
      ),
  );
  settlements = computed(() => this.data.settlements().filter((s) => s.driverId === this.id()));
  revenue = computed(() => Number(this.finance()['revenue'] ?? 0));
  spend = computed(() => Number(this.finance()['spend'] ?? 0));
  profit = computed(() => Number(this.finance()['profit'] ?? 0));
  outstanding = computed(() => Number(this.finance()['outstanding'] ?? 0));
  details() {
    const e = this.entity();
    if (!e) return [];
    const fields =
      this.kind === 'customers'
        ? [
            ['Customer type', e.type],
            ['MC / USDOT', e.mcNumber + ' / ' + e.dotNumber],
            ['Contact', e.contactName],
            ['Phone', e.phone],
            ['Billing email', e.email],
            ['Billing address', e.billingAddress],
            ['Payment terms', e.paymentTermsDays + ' days'],
            ['Credit limit', '$' + Number(e.creditLimit ?? 0).toLocaleString('en-US')],
          ]
        : this.kind === 'vendors'
          ? [
              ['Vendor type', e.type],
              ['Phone', e.phone],
              ['Email', e.email],
              ['Address', e.address],
              ['Notes', e.notes],
            ]
          : [];
    return fields;
  }
  async saveNotes() {
    await this.a.run(async () => {
      await this.data.saveCustomerNotes(this.id(), this.notes);
      this.a.notify('Customer notes saved.');
    });
  }
  tripColumns = tripColumns;
  expenseColumns = expenseColumns;
  fuelColumns = fuelColumns;
  invoiceColumns = invoiceColumns;
  documentColumns = documentColumns;
  maintenanceColumns = maintenanceColumns;
  paymentColumns: Column[] = [
    { field: 'invoice', idField: 'invoiceId', label: 'Invoice', type: 'link', route: '/invoices' },
    { field: 'paymentDate', label: 'Date', type: 'date' },
    { field: 'amount', label: 'Amount', type: 'money' },
    { field: 'paymentMethod', label: 'Method' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  settlementColumns: Column[] = [
    {
      field: 'settlementNumber',
      idField: 'id',
      label: 'Settlement',
      type: 'link',
      route: '/settlements',
    },
    { field: 'periodStart', label: 'Period start', type: 'date' },
    { field: 'periodEnd', label: 'Period end', type: 'date' },
    { field: 'grossPay', label: 'Load pay', type: 'money' },
    { field: 'reimbursements', label: 'Reimbursements', type: 'money' },
    { field: 'deductions', label: 'Deductions', type: 'money' },
    { field: 'netPay', label: 'Net pay', type: 'money' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
}
