import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource, ENTITY_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { DataTable, TableAction } from '../../shared/components/data-table';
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

  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  readonly customersTableActions: TableAction<Customer>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/customers', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Edit Customer', row.id),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'Create invoice',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.commands.open('Create Invoice', row.id, { customerId: row.id }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.CUSTOMERS, row, row.name, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.CUSTOMERS, row, row.name, RecordAction.DEACTIVATE),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.CUSTOMERS, row, row.name, RecordAction.ACTIVATE),
    },
  ];
}
