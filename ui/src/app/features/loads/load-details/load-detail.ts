import { ResourceActionsService } from '../../../core/services/resource-actions.service';
import { LoadAction } from '../load-actions';
import { MenuModule } from 'primeng/menu';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { Column, DataTable } from '../../../shared/components/data-table';
import { documentColumns, invoiceColumns } from '../../../shared/components/domain-columns';
import { SHARED } from '../../../shared/components/ui';
import { loadView } from '../load-presentation';
import { DocumentRecord } from '../../documents/documents.models';
import { Invoice } from '../../invoices/invoices.models';
import { Load, LoadStatus } from '../loads.models';
import { LoadsService } from '../loads.service';
import { LoadRoute } from './route/route';
import { AppRessource } from '../../../core/config/domain-options';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { createDetailTabState } from '../../../shared/utils/detail-tab-state';

@Component({
  selector: 'app-load-detail',
  imports: [
    MenuModule,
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
  private readonly resourceActions = inject(ResourceActionsService);
  readonly loadStatus = LoadStatus;
  readonly loadAction = LoadAction;
  readonly availableActions = computed(() => {
    const load = this.readDetail();
    return load ? this.resourceActions.loadMenuItems(load) : [];
  });
  action(id: LoadAction) {
    return this.availableActions().find((item) => item.id === id);
  }
  execute(id: LoadAction) {
    this.action(id)?.command?.({});
  }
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

  deliver() {
    this.execute(LoadAction.MARK_DELIVERED);
  }
  remove() {
    this.execute(LoadAction.REMOVE_FROM_TRIP);
  }
}
