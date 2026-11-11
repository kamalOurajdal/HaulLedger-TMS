import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { firstValueFrom, tap } from 'rxjs';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { ApiClient } from '../../../data-access/http/api-client';
import { RecordAction } from '../../../domain/models/record-state';
import { DataTable, TableAction } from '../../../shared/components/data-table';
import {
  documentColumns,
  expenseColumns,
  fuelColumns,
  maintenanceColumns,
} from '../../../shared/components/domain-columns';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { HasAccessPipe } from '../../../shared/pipes/has-access.pipe';
import { createDetailTabState } from '../../../shared/utils/detail-tab-state';
import { DetailLoading } from '../../detail-loading';
import { DocumentRecord } from '../../documents/documents.models';
import { Expense } from '../../expenses/expenses.models';
import { FuelTransaction } from '../../fuel/fuel.models';
import { MaintenanceRecord } from '../../maintenance/maintenance.models';
import { Vendor } from '../vendors.models';
import { VendorsService } from '../vendors.service';

@Component({
  selector: 'app-vendor-detail',
  imports: [
    HasAccessPipe,
    TooltipModule,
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
  templateUrl: './vendor-detail.html',
})
export class VendorDetail extends ResourceDetailBase<Vendor, VendorsService> {
  private readonly commandDestroy = inject(DestroyRef);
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
  private readonly expensesTab = createDetailTabState({
    tab: 'Expenses',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.expenses(id, page, { ...sort }),
  });
  readonly expensesState = this.expensesTab.state;
  readonly expensesPageChanges = this.expensesTab.pageChanges;
  readonly expensesSort = this.expensesTab.sort;
  private readonly maintenanceTab = createDetailTabState({
    tab: 'Maintenance',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.maintenance(id, page, { ...sort }),
  });
  readonly maintenanceState = this.maintenanceTab.state;
  readonly maintenancePageChanges = this.maintenanceTab.pageChanges;
  readonly maintenanceSort = this.maintenanceTab.sort;
  private readonly fuelsTab = createDetailTabState({
    tab: 'Fuel Transactions',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.fuel(id, page, { ...sort }),
  });
  readonly fuelsState = this.fuelsTab.state;
  readonly fuelsPageChanges = this.fuelsTab.pageChanges;
  readonly fuelsSort = this.fuelsTab.sort;
  readonly readDocuments = computed<DocumentRecord[]>(
    () => (this.documentsState()?.value?.data ?? []) as DocumentRecord[],
  );
  readonly readExpenses = computed<Expense[]>(
    () => (this.expensesState()?.value?.data ?? []) as Expense[],
  );
  readonly readFuels = computed<FuelTransaction[]>(
    () => (this.fuelsState()?.value?.data ?? []) as FuelTransaction[],
  );
  readonly readMaintenance = computed<MaintenanceRecord[]>(
    () => (this.maintenanceState()?.value?.data ?? []) as MaintenanceRecord[],
  );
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
  expenses = this.readExpenses;
  fuel = this.readFuels;
  maintenance = this.readMaintenance;
  documents = computed(() => this.readDocuments());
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
  async saveNotes() {
    await this.a.run(async () => {
      await firstValueFrom(
        this.data.saveVendorNotes(this.id(), this.notes).pipe(
          tap(() => this.refresh()),
          takeUntilDestroyed(this.commandDestroy),
        ),
      );
      this.a.notify('Customer notes saved.');
    });
  }
  expenseColumns = expenseColumns;
  fuelColumns = fuelColumns;
  documentColumns = documentColumns;
  maintenanceColumns = maintenanceColumns;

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

  readonly expensesTableActions: TableAction<Expense>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/expenses', row.id]),
    },
    {
      icon: 'pi pi-wrench',
      tooltip: 'Manage maintenance expenses',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => !!row.maintenanceRecordId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Maintenance', row.maintenanceRecordId!),
    },
    {
      icon: 'pi pi-upload',
      tooltip: 'Upload document',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.uploadDocument(),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.EXPENSES, row, 'Expense', RecordAction.DELETE),
    },
    {
      icon: 'pi pi-minus-circle',
      tooltip: 'Remove driver adjustment',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.EXPENSES,
          row,
          'Expense',
          RecordAction.REMOVE_ADJUSTMENT,
        ),
    },
  ];

  readonly fuelTableActions: TableAction<FuelTransaction>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/fuel', row.id]),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'View expense',
      visible: (row) => !!row.expenseId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/expenses', row.expenseId]),
    },
    {
      icon: 'pi pi-upload',
      tooltip: 'Upload document',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      visible: (row) => !!row.expenseId,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.uploadDocument(),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.FUEL, row, 'FuelTransaction', RecordAction.DELETE),
    },
  ];

  readonly maintenanceTableActions: TableAction<MaintenanceRecord>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/maintenance', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Maintenance', row.id),
    },
    {
      icon: 'pi pi-plus',
      tooltip: 'Add expense',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Maintenance', row.id, { addExpense: true }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.MAINTENANCE,
          row,
          'MaintenanceRecord',
          RecordAction.DELETE,
        ),
    },
  ];

  readonly vendorsTableActions: TableAction<Vendor>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/vendors', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Vendor', row.id),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.VENDORS, row, row.name, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.VENDORS, row, row.name, RecordAction.DEACTIVATE),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.VENDORS, row, row.name, RecordAction.ACTIVATE),
    },
  ];
}
