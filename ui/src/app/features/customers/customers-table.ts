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
import { CustomersActions } from './customers-actions';
import { Customer } from './customers.models';
import { CustomersService } from './customers.service';

@Component({
  providers: [CustomersActions],
  selector: 'app-customers-table',
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './customers-table.html',
})
export class CustomersTable extends ResourceTableBase<Customer> {
  readonly rowActions = inject(CustomersActions);
  readonly customersTableActions = this.rowActions.customersTableActions;

  constructor() {
    super(AppRessource.CUSTOMERS, inject(CustomersService));
  }

  appResource = AppRessource;

}
