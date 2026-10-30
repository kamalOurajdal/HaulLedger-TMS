import { InboxStatus } from './inbox.enums.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { eligibility } from '../../common/domain/lifecycle.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  documentLifecycleInclude,
  documentHasBusinessHistory,
} from '../documents/documents.lifecycle.js';
export const inboxLifecycleInclude = {
  document: { include: documentLifecycleInclude },
  extractionResult_inboxItem: true,
} satisfies Prisma.InboxItemInclude;
export function inboxLifecycle(
  row: Prisma.InboxItemGetPayload<{ include: typeof inboxLifecycleInclude }>,
) {
  const linked =
    !!row.processedEntityId ||
    !!(
      row.document &&
      (documentHasBusinessHistory(row.document) ||
        (row.document.load && !row.document.load.deletedAt) ||
        (row.document.trip && !row.document.trip.deletedAt))
    );
  return {
    delete: eligibility(
      (linked ||
        row.status === InboxStatus.PROCESSED ||
        row.status === InboxStatus.PROCESSING ||
        row.extractionResult_inboxItem.some((v) => v.confirmed)) && {
        code: ErrorCode.INBOX_HISTORY,
        message:
          'This item has processing or confirmed extraction history. Archive it to preserve its sources and created records.',
      },
    ),
    ...(!row.archivedAt
      ? {
          archive: eligibility(
            row.status === InboxStatus.PROCESSING && {
              code: ErrorCode.EXTRACTION_RUNNING,
              message: 'Wait for extraction to finish before archiving.',
            },
          ),
        }
      : {}),
    ...(!row.archivedAt &&
    isOneOf(row.status, [InboxStatus.NEW, InboxStatus.NEEDS_REVIEW]) &&
    !linked
      ? { dismiss: eligibility() }
      : {}),
  };
}
