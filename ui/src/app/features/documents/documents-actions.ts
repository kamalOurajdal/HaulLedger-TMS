import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DOCUMENT_ROLES } from '../../core/auth/action-permissions';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { TableAction } from '../../shared/components/data-table';
import { navigateAfterDeletion } from '../../shared/utils/deletion-navigation';
import { DocumentRecord } from './documents.models';
import { DocumentsService } from './documents.service';

@Injectable()
export class DocumentsActions {
  readonly documentsTableActions: TableAction<DocumentRecord>[] = [
    {
      icon: 'pi pi-check',
      tooltip: 'Mark verified',
      allowedRoles: DOCUMENT_ROLES,
      visible: (row) => row.status === 'UPLOADED',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.verifyDocument(row),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: DOCUMENT_ROLES,
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.deleteDocument(row),
    },
    {
      icon: 'pi pi-inbox',
      tooltip: 'Archive',
      allowedRoles: DOCUMENT_ROLES,
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.archiveDocument(row),
    },
  ];
  readonly commands = inject(ActionsService);

  private readonly permissions = inject(AuthStore);
  private readonly resourceData = inject(DocumentsService);
  private readonly actionRouter = inject(Router);

  deleteDocument(row: DocumentRecord) {
    if (!row.id || !this.permissions.hasAccess(DOCUMENT_ROLES)) return;
    this.commands.confirmFor(
      {
        header: 'Delete document?',
        message: 'You are about to delete this document.',
        effects: [
          'The document metadata will be removed from active views.',
          'The stored file and parent business record are retained.',
        ],
        warning: 'This cannot be undone.',
        acceptLabel: 'Delete document',
      },
      async () => {
        if (!this.permissions.hasAccess(DOCUMENT_ROLES)) return;
        const companyId = this.permissions.company()?.id;
        await this.commands.mutate(this.resourceData.delete(row.id), 'Document deleted.');
        await navigateAfterDeletion(
          this.actionRouter,
          this.permissions,
          companyId,
          'documents',
          row.id,
        );
      },
    );
  }

  archiveDocument(row: DocumentRecord) {
    if (!row.id || !this.permissions.hasAccess(DOCUMENT_ROLES)) return;
    this.commands.confirmFor(
      {
        header: 'Archive document?',
        message: 'You are about to archive this document.',
        effects: [
          'The item and its source history are kept.',
          'Its documents and any created loads, expenses, or fuel purchases remain unchanged.',
        ],
        warning: '',
        acceptLabel: 'Archive document',
      },
      async () => {
        if (!this.permissions.hasAccess(DOCUMENT_ROLES)) return;
        await this.commands.mutate(this.resourceData.archive(row.id), 'Document archived.');
      },
    );
  }
  verifyDocument(row: DocumentRecord) {
    if (!this.permissions.hasAccess(DOCUMENT_ROLES) || row.status !== 'UPLOADED') return;
    return this.commands.run(() =>
      this.commands.mutate(
        this.resourceData.updateDocument(row.id, { status: 'VERIFIED' }),
        'Document verified.',
      ),
    );
  }
  readonly reviewError = signal('');
  reviewDocument(row: DocumentRecord, type: DocumentRecord['type']) {
    if (!this.permissions.hasAccess(DOCUMENT_ROLES)) return Promise.resolve(false);
    const companyId = this.permissions.company()?.id;
    this.reviewError.set('');
    return this.commands.run(async () => {
      try {
        await this.commands.mutate(
          this.resourceData.updateDocument(row.id, { type, status: 'VERIFIED' }),
          'Document metadata reviewed.',
        );
      } catch (error) {
        if (companyId === this.permissions.company()?.id)
          this.reviewError.set((error as Error).message);
        throw error;
      }
    });
  }
}
