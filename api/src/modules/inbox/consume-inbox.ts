import { InboxStatus } from './inbox.enums.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { DocumentStatus } from '../documents/documents.enums.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import type { Transaction } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';

/** Consume the source in the same transaction as creation; concurrent retries cannot create duplicates. */
export async function consumeInbox(
  tx: Transaction,
  a: Actor,
  inboxId: string | undefined,
  target: { loadId?: string; expenseId?: string },
) {
  if (!inboxId) return;
  const item = found(
    await tx.inboxItem.findFirst({
      where: { companyId: a.companyId, id: inboxId, deletedAt: null },
      include: { document: true, extractionResult_inboxItem: true },
    }),
    'Inbox item',
  );
  invariant(
    !item.archivedAt &&
      !item.processedEntityId &&
      isOneOf(item.status, [InboxStatus.NEW, InboxStatus.NEEDS_REVIEW]),
    ErrorCode.INBOX_ALREADY_PROCESSED,
    'This inbox item is already processed, dismissed, or archived. Refresh the inbox before continuing.',
  );
  invariant(
    item.extractionResult_inboxItem.every((field) => field.confirmed),
    ErrorCode.UNCONFIRMED_EXTRACTION,
    'Confirm extracted fields before creating a record.',
  );
  if (item.document) {
    invariant(
      !item.document.deletedAt &&
        item.document.status !== DocumentStatus.ARCHIVED &&
        !item.document.loadId &&
        !item.document.expenseId &&
        !item.document.tripId,
      ErrorCode.SOURCE_ALREADY_LINKED,
      'This source document is archived or already linked to a business record.',
    );
    await tx.document.update({
      where: { companyId_id: { companyId: a.companyId, id: item.document.id } },
      data: target,
    });
  }
  await tx.inboxItem.update({
    where: { companyId_id: { companyId: a.companyId, id: inboxId } },
    data: {
      status: InboxStatus.PROCESSED,
      processedEntityType: target.loadId ? 'Load' : 'Expense',
      processedEntityId: target.loadId ?? target.expenseId,
    },
  });
  await tx.auditLog.create({
    data: {
      companyId: a.companyId,
      userId: a.id,
      entityType: 'InboxItem',
      entityId: inboxId,
      action: 'INBOX_CONSUMED',
      newValue: target,
    },
  });
}
