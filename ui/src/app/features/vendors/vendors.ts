import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource, ENTITY_STATUSES } from '../../core/config/domain-options';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { Vendor } from './vendors.models';
import { VendorsService } from './vendors.service';

@Component({
  selector: 'app-vendors',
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
  templateUrl: './vendors.html',
})
export class Vendors extends ResourcePageBase<
  Vendor,
  ObservableValue<ReturnType<VendorsService['stats']>>
> {
  constructor() {
    super(AppRessource.VENDORS, inject(VendorsService), { loadStats: false });
  }

  kind: 'customers' | 'vendors' = 'vendors';
  status = signal('ACTIVE');
  title = this.kind.charAt(0).toUpperCase() + this.kind.slice(1);
  action = 'Add Vendor';
  subtitle = 'The people and businesses that keep your fleet moving.';
  statuses() {
    return [...ENTITY_STATUSES];
  }
}
