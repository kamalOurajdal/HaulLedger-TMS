import { MenuModule } from 'primeng/menu';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { firstValueFrom, tap } from 'rxjs';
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
  private destroyRef = inject(DestroyRef);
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
    if (!this.load()) return;
    this.actionService.confirm('Mark this commercial load delivered?', async () => {
      await firstValueFrom(
        this.loadService.update(this.load()!.id, LoadStatus.DELIVERED, this.view()?.tripId).pipe(
          tap(() => this.refresh()),
          takeUntilDestroyed(this.destroyRef),
        ),
      );
      this.actionService.notify('Load marked delivered. Add a POD to complete the paperwork.');
    });
  }

  remove() {
    if (!this.load() || !this.view()?.tripId) return;
    const loadId = this.load()!.id;
    const tripId = this.view()!.tripId!;
    this.actionService.confirm(
      `Remove ${loadId} from Trip ${tripId}? The load will become available for dispatch again.`,
      async () => {
        await firstValueFrom(
          this.loadService.removeFromTrip(loadId, tripId).pipe(
            tap(() => this.refresh()),
            takeUntilDestroyed(this.destroyRef),
          ),
        );
        this.actionService.notify(
          `${loadId} removed from ${tripId} and is available for dispatch.`,
        );
      },
    );
  }
}
