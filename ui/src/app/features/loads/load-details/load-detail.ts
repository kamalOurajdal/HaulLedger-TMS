import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { TooltipModule } from 'primeng/tooltip';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { ApiClient } from '../../../data-access/http/api-client';
import { RecordAction } from '../../../domain/models/record-state';
import { Column, DataTable, TableAction } from '../../../shared/components/data-table';
import { documentColumns, invoiceColumns } from '../../../shared/components/domain-columns';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { HasAccessPipe } from '../../../shared/pipes/has-access.pipe';
import { createDetailTabState } from '../../../shared/utils/detail-tab-state';
import { DocumentRecord } from '../../documents/documents.models';
import { Invoice } from '../../invoices/invoices.models';
import { loadView } from '../load-presentation';
import { canAssignLoad, canEditLoad, canInvoiceLoad, canRemoveLoad } from '../load-rules';
import { Load, LoadStatus } from '../loads.models';
import { LoadsService } from '../loads.service';
import { LoadRoute } from './route/route';

@Component({
  selector: 'app-load-detail',
  imports: [
    HasAccessPipe,
    TooltipModule,
    CommonModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    LoadRoute,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './load-detail.html',
})
export class LoadDetail extends ResourceDetailBase<Load, LoadsService> {
  readonly loadStatus = LoadStatus;
  readonly canAssignLoad = canAssignLoad;
  // Configuration
  readonly appResource = AppRessource;
  readonly loadService = this.data;
  readonly authStore = this.auth;

  readonly invoiceColumns = invoiceColumns;
  readonly documentColumns = documentColumns;
  readonly stopColumns: Column[] = [];

  // Detail
  readonly load = this.readDetail;

  readonly view = computed(() => {
    const load = this.load();
    return load ? loadView(load) : undefined;
  });

  // Tabs
  readonly selectedTab = signal('Overview');

  // Documents tab
  private readonly documentsTab = createDetailTabState({
    tab: 'Documents',
    recordId: this.recordId,
    refreshTick: this.refreshTick,
    company: this.auth.company,
    selectedTab: this.selectedTab,
    fetch: (id, page, sort) => this.data.documents(id, page, { ...sort }),
  });

  readonly documentsState = this.documentsTab.state;
  readonly documentsSort = this.documentsTab.sort;
  readonly documentsPageChanges = this.documentsTab.pageChanges;

  readonly readDocuments = computed<DocumentRecord[]>(
    () => this.documentsState()?.value?.data ?? [],
  );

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
  readonly invoicesSort = this.invoicesTab.sort;
  readonly invoicesPageChanges = this.invoicesTab.pageChanges;

  readonly readInvoices = computed<Invoice[]>(() => this.invoicesState()?.value?.data ?? []);

  // Derived data
  readonly invoices = this.readInvoices;

  readonly documents = this.readDocuments;

  constructor() {
    super(AppRessource.LOADS, inject(LoadsService));
  }
  readLoadView(load: Load) {
    return loadView(load);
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

  readonly loadsTableActions: TableAction<Load>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/loads', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit load',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canEditLoad(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Load', row.id),
    },
    {
      icon: 'pi pi-send',
      tooltip: 'Assign to trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canAssignLoad(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Dispatch Load', row.id),
    },
    {
      icon: 'pi pi-times',
      tooltip: 'Remove from trip',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => canRemoveLoad(row),
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.removeLoad(row),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'Create invoice',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => canInvoiceLoad(row),
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.open('Create Invoice', row.id, {
          customerId: row.customerId,
          loadId: row.id,
        }),
    },
    {
      icon: 'pi pi-copy',
      tooltip: 'Duplicate load',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      visible: (row) => !row.deletedAt,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Duplicate Load', row.id),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.LOADS, row, row.loadNumber, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Cancel',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.LOADS, row, row.loadNumber, RecordAction.CANCEL),
    },
  ];

  private readonly loadData = inject(LoadsService);
  removeLoad(load: Load) {
    const tripId = load.assignment?.tripId;
    if (!tripId || !canRemoveLoad(load)) return;
    this.commands.confirmFor(
      AppRessource.LOADS,
      `Remove ${load.loadNumber} from its trip? The load will become available for dispatch again.`,
      () =>
        this.commands.mutate(
          this.loadData.removeFromTrip(load.id, tripId),
          'Load removed from trip.',
        ),
    );
  }
}
