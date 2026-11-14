import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES, DISPATCH_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { InvoiceEditor } from '../invoices/invoice-editor/invoice-editor';
import { CustomerForm } from './customer-form/customer-form';
import { Customer } from './customers.models';
import { CustomersService } from './customers.service';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class CustomersActions {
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
      allowedRoles: DISPATCH_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(CustomerForm, {
          header: 'Edit Customer',
          data: { mode: FormMode.Edit, recordId: row.id },
        }),
    },
    {
      icon: 'pi pi-receipt',
      tooltip: 'Create invoice',
      allowedRoles: ACCOUNTING_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(InvoiceEditor, {
          header: 'Create Invoice',
          data: { mode: FormMode.Create, values: { customerId: row.id } },
        }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: DISPATCH_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteCustomer(row),
    },
    {
      icon: 'pi pi-ban',
      tooltip: 'Deactivate',
      allowedRoles: DISPATCH_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deactivateCustomer(row),
    },
    {
      icon: 'pi pi-refresh',
      tooltip: 'Reactivate',
      allowedRoles: DISPATCH_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.activateCustomer(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(CustomersService);

  deleteCustomer(row: Customer) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Delete customer?',
        message: 'You are about to delete this customer.',
        effects: [
          'This unused or safely removable customer will be removed from active views.',
          'Existing business relationships and protected history are retained.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete customer',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Customer deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'customers',
          row.id,
        );
      },
    );
  }

  deactivateCustomer(row: Customer) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Deactivate customer?',
        message: 'You are about to deactivate this customer.',
        effects: [
          'This customer will be excluded from new assignments and selections.',
          'Existing trips, costs, invoices, and driver obligations remain unchanged.',
        ],
        warning: 'Existing history is retained.',
        acceptLabel: 'Deactivate customer',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        await this.commands.mutate(this.resourceData.deactivate(row.id), 'Customer deactivated.');
      },
    );
  }

  activateCustomer(row: Customer) {
    if (!row.id || !this.permissions.hasAccess(DISPATCH_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Reactivate customer?',
        message: 'You are about to reactivate this customer.',
        effects: ['This customer will be available for new assignments and selections again.'],
        warning: '',
        acceptLabel: 'Reactivate customer',
      },
      async () => {
        if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
        await this.commands.mutate(this.resourceData.activate(row.id), 'Customer reactivated.');
      },
    );
  }
  saveNotes(id: string, notes: string) {
    if (!this.permissions.hasAccess(DISPATCH_ROLES)) return;
    return this.commands.run(() =>
      this.commands.mutate(this.resourceData.saveCustomerNotes(id, notes), 'Customer notes saved.'),
    );
  }
}
