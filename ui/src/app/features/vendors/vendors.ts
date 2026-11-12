import { FormMode } from '../../shared/forms/form-dialog-data';
import { VendorForm } from './vendor-form/vendor-form';
import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource, ENTITY_STATUSES } from '../../core/config/domain-options';
import { ResourceStatisticsBase } from '../../shared/components/base/resource-statistics.base';
import { SHARED } from '../../shared/components/ui';
import { VendorsService } from './vendors.service';

import { ObservableValue } from '../../shared/components/base/resource-page.base';
import { VendorsTable } from './vendors-table';
@Component({
  selector: 'app-vendors',
  imports: [
    VendorsTable,

    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
  ],
  templateUrl: './vendors.html',
})
export class Vendors extends ResourceStatisticsBase<
  ObservableValue<ReturnType<VendorsService['stats']>>
> {
  readonly VendorForm = VendorForm;
  readonly FormMode = FormMode;
  constructor() {
    super(AppRessource.VENDORS, inject(VendorsService), false);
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
