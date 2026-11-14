import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { ACCOUNTING_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { PaymentForm } from '../payments/payment-form/payment-form';
import { PaymentsService } from '../payments/payments.service';
import { InvoiceEditor } from './invoice-editor/invoice-editor';
import { Invoice, InvoiceStatus } from './invoices.models';
import { InvoicesService } from './invoices.service';

/** Shared row and record actions; one instance per consuming view. */
@Injectable()
export class InvoicesActions {
  readonly invoicesTableActions: TableAction<Invoice>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/invoices', row.id]),
    },
    {
      icon: 'pi pi-pencil',
      tooltip: 'Edit',
      allowedRoles: ACCOUNTING_ROLES,
      visible: (row) => row.status === 'DRAFT',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(InvoiceEditor, {
          header: 'Edit Invoice',
          data: { mode: FormMode.Edit, recordId: row.id },
        }),
    },
    {
      icon: 'pi pi-send',
      tooltip: 'Mark sent',
      allowedRoles: ACCOUNTING_ROLES,
      visible: (row) => row.status === 'DRAFT',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.sendInvoice(row),
    },
    {
      icon: 'pi pi-dollar',
      tooltip: 'Record payment',
      allowedRoles: ACCOUNTING_ROLES,
      visible: (row) => !['DRAFT', 'PAID'].includes(row.status) && Number(row.balance) > 0,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.show(PaymentForm, {
          header: 'Record Payment',
          data: {
            mode: FormMode.Create,
            values: { invoiceId: row.id, amount: Number(row.balance) },
          },
        }),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ACCOUNTING_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteInvoice(row),
    },
  ];
  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(InvoicesService);

  deleteInvoice(row: Invoice) {
    if (!row.id || !this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Delete invoice?',
        message: 'You are about to permanently delete this invoice.',
        effects: [
          'The invoice and all its charges will be deleted.',
          'All payment records for this invoice will also be deleted.',
          'Linked loads will be available to invoice again if they have no other active invoice.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete invoice',
      },
      async () => {
        if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Invoice deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'invoices',
          row.id,
        );
      },
    );
  }
  sendInvoice(row: Invoice) {
    if (!this.permissions.hasAccess(ACCOUNTING_ROLES) || row.status !== 'DRAFT') return;
    this.commands.confirm('Mark this invoice as sent? No message will be sent.', () => {
      if (!this.permissions.hasAccess(ACCOUNTING_ROLES) || row.status !== 'DRAFT') return;
      return this.commands.mutate(
        this.resourceData.setInvoiceStatus(row.id, InvoiceStatus.SENT),
        'Invoice marked as sent. No message was sent.',
      );
    });
  }
  private readonly payments = inject(PaymentsService);
  payInvoice(row: Invoice) {
    if (
      !this.permissions.hasAccess(ACCOUNTING_ROLES) ||
      row.status === InvoiceStatus.DRAFT ||
      Number(row.balance) <= 0
    )
      return;
    this.commands.confirm('Record the remaining balance as a payment?', () => {
      if (!this.permissions.hasAccess(ACCOUNTING_ROLES)) return;
      return this.commands.mutate(
        this.payments.recordPayment(row.id, {
          amount: Number(row.balance).toFixed(2),
          method: 'OTHER',
          referenceNumber: 'Manual balance payment',
          paymentDate: new Date().toISOString(),
        }),
        'Invoice paid in full.',
      );
    });
  }
}
