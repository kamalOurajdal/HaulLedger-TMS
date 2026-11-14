import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { DataTable } from '../../shared/components/data-table';

import { SHARED } from '../../shared/components/ui';
import { VendorsActions } from './vendors-actions';
import { Vendor } from './vendors.models';
import { VendorsService } from './vendors.service';

@Component({
  providers: [VendorsActions],
  selector: 'app-vendors-table',
  imports: [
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
}
