import { ErrorCode } from '../../common/domain/error-code.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { assertEligible } from '../../common/domain/lifecycle.js';
import { inboxLifecycle, inboxLifecycleInclude } from './inbox.lifecycle.js';
import { AuditService } from '../../database/audit.service.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { readDetail, readPage } from '../../common/query/read-model.js';
import { PrismaService } from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import type { Actor } from '../auth/actor.js';
import {
  ConfirmExtractionDto,
  CreateInboxDto,
  UpdateInboxDto,
} from './inbox.dto.js';
import { InboxStatus } from './inbox.enums.js';
import { inboxReadOptions, inboxWhere, inboxTabs } from './inbox.read-model.js';
@Injectable()
export class InboxService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.inboxItem, inboxWhere(a, q), q, {
      ...inboxReadOptions,
    });
  }
  async stats(a: Actor, q: ListQuery) {
    const where = inboxWhere(a, { ...q, tab: undefined });
    return Object.fromEntries(
      await Promise.all(
        Object.entries(inboxTabs).map(async ([tab, condition]) => [
          tab,
          await this.db.inboxItem.count({ where: { AND: [where, condition] } }),
        ]),
      ),
    );
  }
  async get(a: Actor, id: string) {
    return found(
      await this.db.inboxItem.findFirst({
        where: { companyId: a.companyId, id, deletedAt: null },
        include: { extractionResult_inboxItem: true, document: true },
      }),
      'Inbox item',
    );
  }
  create(a: Actor, d: CreateInboxDto) {
    return this.db.transaction(async (tx) => {
      invariant(
        d.rawText || d.documentId,
        ErrorCode.VALIDATION_ERROR,
        'Inbox items require text or a document.',
        422,
      );
      await validateReferences(tx, a.companyId, d);
      return tx.inboxItem.create({ data: { ...d, companyId: a.companyId } });
    });
  }
  update(a: Actor, id: string, d: UpdateInboxDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.inboxItem.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: inboxLifecycleInclude,
        }),
        'Inbox item',
      );
      invariant(
        !old.archivedAt &&
          old.status !== InboxStatus.PROCESSED &&
          !old.processedEntityId,
        ErrorCode.INBOX_LOCKED,
        'Processed or archived items cannot be reopened. Their created business records must be managed separately.',
      );
      invariant(
        d.status === InboxStatus.IGNORED,
        ErrorCode.EXTRACTION_WORKFLOW_REQUIRED,
        'Create the business record from this item to mark it processed. Extraction states are managed by the processing workflow.',
      );
      const available = inboxLifecycle(old).dismiss;
      invariant(
        available,
        ErrorCode.INBOX_LOCKED,
        'Only unlinked, unprocessed review items can be dismissed. Archive this item to preserve its history.',
      );
      assertEligible(available);
      const saved = await tx.inboxItem.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: d,
      });
      await this.audit.write(
        tx,
        a,
        'InboxItem',
        id,
        d.status === InboxStatus.IGNORED
          ? 'INBOX_DISMISSED'
          : 'INBOX_STATUS_CHANGED',
        {
          oldValue: { status: old.status },
          newValue: { status: saved.status },
        },
      );
      return saved;
    });
  }
  confirm(a: Actor, id: string, fieldId: string, d: ConfirmExtractionDto) {
    return this.db.transaction(async (tx) => {
      const item = found(
        await tx.inboxItem.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
        }),
        'Inbox item',
      );
      invariant(
        !item.archivedAt &&
          isOneOf(item.status, [InboxStatus.NEW, InboxStatus.NEEDS_REVIEW]) &&
          !item.processedEntityId,
        ErrorCode.INBOX_LOCKED,
        'Only unprocessed review items can be confirmed.',
      );
      found(
        await tx.extractionResult.findFirst({
          where: { companyId: a.companyId, id: fieldId, inboxItemId: id },
        }),
        'Extraction field',
      );
      return tx.extractionResult.update({
        where: { companyId_id: { companyId: a.companyId, id: fieldId } },
        data: { extractedValue: d.value, confirmed: d.confirmed ?? true },
      });
    });
  }

  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const row = found(
        await tx.inboxItem.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: inboxLifecycleInclude,
        }),
        'InboxItem',
      );
      assertEligible(inboxLifecycle(row).delete);
      const saved = await tx.inboxItem.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { deletedAt: new Date(), deletedByUserId: a.id },
      });
      // Keep storage objects; removal never destroys retained evidence or a parent record.
      await this.audit.write(tx, a, 'InboxItem', id, 'INBOX_DELETED');
      return saved;
    });
  }
  archive(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const row = found(
        await tx.inboxItem.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: inboxLifecycleInclude,
        }),
        'InboxItem',
      );
      const available = inboxLifecycle(row).archive;
      invariant(
        available,
        ErrorCode.ALREADY_ARCHIVED,
        'This record is already archived.',
      );
      assertEligible(available);
      const saved = await tx.inboxItem.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { archivedAt: new Date(), archivedByUserId: a.id },
      });
      await this.audit.write(tx, a, 'InboxItem', id, 'INBOX_ARCHIVED', {
        oldValue: { status: row.status },
      });
      return saved;
    });
  }

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.inboxItem,
      { companyId: a.companyId, deletedAt: null, id },
      { ...inboxReadOptions },
    );
  }
}
