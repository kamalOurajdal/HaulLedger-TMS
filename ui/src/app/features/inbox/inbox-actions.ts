import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import {
  ACCOUNTING_ROLES,
  DISPATCH_ROLES,
  DOCUMENT_ROLES,
} from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { FuelForm } from '../fuel/fuel-form/fuel-form';
import { LoadForm } from '../loads/load-form/load-form';
import { MaintenanceForm } from '../maintenance/maintenance-form/maintenance-form';
import { InboxItem } from './inbox.models';
import { InboxService } from './inbox.service';

@Injectable()
export class InboxActions {
  readonly inboxTableActions: TableAction<InboxItem>[] = [
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: DOCUMENT_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteInboxItem(row),
    },
    {
      icon: 'pi pi-inbox',
      tooltip: 'Archive',
      allowedRoles: DOCUMENT_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.archiveInboxItem(row),
    },
    {
      icon: 'pi pi-times',
      tooltip: 'Dismiss',
      allowedRoles: DOCUMENT_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.dismissInboxItem(row),
    },
  ];
  readonly commands = inject(ActionsService);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(InboxService);
  private readonly actionRouter = inject(Router);

  deleteInboxItem(row: InboxItem) {
    if (!row.id || !this.permissions.hasAccess(DOCUMENT_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Delete inbox item?',
        message: 'You are about to delete this inbox item.',
        effects: [
          'The inbox item will be removed from active views.',
          'Stored files, source history, and any created loads, expenses, or fuel purchases are retained.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete inbox item',
      },
      async () => {
        if (!this.permissions.hasAccess(DOCUMENT_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Inbox item deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'inbox',
          row.id,
        );
      },
    );
  }

  archiveInboxItem(row: InboxItem) {
    if (!row.id || !this.permissions.hasAccess(DOCUMENT_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Archive inbox item?',
        message: 'You are about to archive this inbox item.',
        effects: [
          'The item and its source history are kept.',
          'Its documents and any created loads, expenses, or fuel purchases remain unchanged.',
        ],
        warning: '',
        acceptLabel: 'Archive inbox item',
      },
      async () => {
        if (!this.permissions.hasAccess(DOCUMENT_ROLES)) return;
        await this.commands.mutate(this.resourceData.archive(row.id), 'Inbox item archived.');
      },
    );
  }

  dismissInboxItem(row: InboxItem) {
    if (!row.id || !this.permissions.hasAccess(DOCUMENT_ROLES)) return;
    this.commands.confirm(
      {
        header: 'Dismiss inbox item?',
        message: 'You are about to dismiss this inbox item.',
        effects: [
          'The item and its source history are kept.',
          'Its documents and any created loads, expenses, or fuel purchases remain unchanged.',
        ],
        warning: '',
        acceptLabel: 'Dismiss inbox item',
      },
      async () => {
        if (!this.permissions.hasAccess(DOCUMENT_ROLES)) return;
        await this.commands.mutate(this.resourceData.dismiss(row.id), 'Inbox item dismissed.');
      },
    );
  }
  editItem(item: InboxItem) {
    if (
      !this.permissions.hasAccess(DOCUMENT_ROLES) ||
      item.archivedAt ||
      item.processedEntityId ||
      !['NEW', 'NEEDS_REVIEW'].includes(item.status)
    )
      return;
    if (item.extractionResult_inboxItem?.some((field) => !field.confirmed)) {
      this.commands.notify(
        'Review and confirm each extracted field first.',
        'Review required',
        'warn',
      );
      return;
    }
    const type = item.document?.type;
    const title =
      type === 'LOAD_OFFER'
        ? 'New Load'
        : type === 'FUEL_RECEIPT'
          ? 'Add Fuel'
          : type === 'MAINTENANCE_INVOICE'
            ? 'Add Maintenance'
            : 'Upload Document';
    if (title === 'Upload Document') return this.commands.uploadDocument();
    if (!this.permissions.hasAccess(type === 'LOAD_OFFER' ? DISPATCH_ROLES : ACCOUNTING_ROLES))
      return;
    const values = {
      ...Object.fromEntries(
        (item.extractionResult_inboxItem ?? []).map((field) => [field.field, field.extractedValue]),
      ),
      sourceInboxId: item.id,
    };
    const component =
      type === 'LOAD_OFFER' ? LoadForm : type === 'FUEL_RECEIPT' ? FuelForm : MaintenanceForm;
    return this.commands.show(component, {
      header: title,
      data: { mode: FormMode.Create, values: values },
    });
  }
  confirmField(item: InboxItem, field: string) {
    if (!this.permissions.hasAccess(DOCUMENT_ROLES)) return;
    const extraction = item.extractionResult_inboxItem?.find((value) => value.field === field);
    if (!extraction) return;
    return this.commands.run(() =>
      this.commands.mutate(
        this.resourceData.confirmExtraction(
          item.id,
          extraction.id,
          String(extraction.extractedValue),
        ),
        'Extracted field confirmed.',
      ),
    );
  }
}
