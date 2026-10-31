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
import { Customer } from './customers.models';
import { CustomersService } from './customers.service';

@Component({
  selector: 'app-customers',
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
  templateUrl: './customers.html',
})
export class Customers extends ResourcePageBase<
  Customer,
  ObservableValue<ReturnType<CustomersService['stats']>>
> {
  constructor() {
    super(AppRessource.CUSTOMERS, inject(CustomersService), { loadStats: false });
  }

  appResource = AppRessource;
  kind: 'customers' | 'vendors' = 'customers';
  status = signal('ACTIVE');
  title = this.kind.charAt(0).toUpperCase() + this.kind.slice(1);
  action = 'Add Customer';
  subtitle = 'The relationships that turn your miles into revenue.';
  statuses() {
    return [...ENTITY_STATUSES];
  }
}
