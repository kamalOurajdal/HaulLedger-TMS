import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource, ENTITY_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { VendorsActions } from './vendors-actions';
import { Vendor } from './vendors.models';
import { VendorsService } from './vendors.service';

@Component({
  providers: [VendorsActions],
  selector: 'app-vendors-table',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './vendors-table.html',
})
export class VendorsTable extends ResourceTableBase<Vendor> {
  readonly rowActions = inject(VendorsActions);
  readonly vendorsTableActions = this.rowActions.vendorsTableActions;

  constructor() {
    super(AppRessource.VENDORS, inject(VendorsService));
  }

  kind: 'customers' | 'vendors' = 'vendors';
  status = signal('ACTIVE');
  title = this.kind.charAt(0).toUpperCase() + this.kind.slice(1);
  action = 'Add Vendor';
  subtitle = 'The people and businesses that keep your fleet moving.';
  statuses() {
    return [...ENTITY_STATUSES];
  }

  readonly commands = inject(ActionsService);
}
