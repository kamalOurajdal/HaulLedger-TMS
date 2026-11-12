import { FormMode } from '../../shared/forms/form-dialog-data';
import { CustomerForm } from './customer-form/customer-form';
import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource, ENTITY_STATUSES } from '../../core/config/domain-options';
import { ResourceStatisticsBase } from '../../shared/components/base/resource-statistics.base';
import { SHARED } from '../../shared/components/ui';
import { CustomersService } from './customers.service';

import { ObservableValue } from '../../shared/components/base/resource-page.base';
import { CustomersTable } from './customers-table';
@Component({
  selector: 'app-customers',
  imports: [
    CustomersTable,

    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
  ],
  templateUrl: './customers.html',
})
export class Customers extends ResourceStatisticsBase<
  ObservableValue<ReturnType<CustomersService['stats']>>
> {
  readonly CustomerForm = CustomerForm;
  readonly FormMode = FormMode;
  constructor() {
    super(AppRessource.CUSTOMERS, inject(CustomersService), false);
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
