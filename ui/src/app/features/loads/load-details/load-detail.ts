import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { Column } from '../../../shared/components/data-table';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { HasAccessPipe } from '../../../shared/pipes/has-access.pipe';
import { DocumentsTable } from '../../documents/documents-table';
import { InvoicesTable } from '../../invoices/invoices-table';
import { loadView } from '../load-presentation';
import { canAssignLoad } from '../load-rules';
import { LoadsActions } from '../loads-actions';
import { Load, LoadStatus } from '../loads.models';
import { LoadsService } from '../loads.service';
import { LoadRoute } from './route/route';

@Component({
  providers: [LoadsActions],
  selector: 'app-load-detail',
  imports: [
    InvoicesTable,
    DocumentsTable,
    HasAccessPipe,
    CommonModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    LoadRoute,
    ...SHARED,
  ],
  templateUrl: './load-detail.html',
})
export class LoadDetail extends ResourceDetailBase<Load, LoadsService> {
  readonly rowActions = inject(LoadsActions);
  readonly loadsTableActions = this.rowActions.loadsTableActions;
  removeLoad = this.rowActions.removeLoad.bind(this.rowActions);

  readonly loadStatus = LoadStatus;
  readonly canAssignLoad = canAssignLoad;
  // Configuration
  readonly appResource = AppRessource;
  readonly loadService = this.data;
  readonly authStore = this.auth;
  readonly stopColumns: Column[] = [];

  // Detail
  readonly load = this.readDetail;

  readonly view = computed(() => {
    const load = this.load();
    return load ? loadView(load) : undefined;
  });

  // Tabs
  readonly selectedTab = signal('Overview');

  constructor() {
    super(AppRessource.LOADS, inject(LoadsService));
  }
  readLoadView(load: Load) {
    return loadView(load);
  }

  readonly commands = inject(ActionsService);
}
