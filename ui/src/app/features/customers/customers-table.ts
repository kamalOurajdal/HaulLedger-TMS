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
import { CustomersActions } from './customers-actions';
import { Customer } from './customers.models';
import { CustomersService } from './customers.service';

@Component({
  providers: [CustomersActions],
  selector: 'app-customers-table',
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
  templateUrl: './customers-table.html',
})
export class CustomersTable extends ResourceTableBase<Customer> {
  readonly rowActions = inject(CustomersActions);
  readonly customersTableActions = this.rowActions.customersTableActions;

  constructor() {
    super(AppRessource.CUSTOMERS, inject(CustomersService));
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

  readonly commands = inject(ActionsService);
}
