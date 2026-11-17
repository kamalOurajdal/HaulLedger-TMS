import type { Transaction } from '../../database/prisma.service.js';
import type { AuditService } from '../../database/audit.service.js';
import type { Actor } from '../auth/actor.js';
import { DocumentStatus } from './documents.enums.js';
import {
  documentLifecycle,
  documentLifecycleInclude,
} from './documents.lifecycle.js';

/** Preserve storage and retained evidence, recording the removed parent in audit. */
export async function detachParentDocuments(
  tx: Transaction,
  a: Actor,
  audit: AuditService,
  parent: 'loadId' | 'tripId',
  id: string,
) {
  const documents = await tx.document.findMany({
    where: { companyId: a.companyId, [parent]: id },
    include: documentLifecycleInclude,
  });
  for (const document of documents) {
    const exclusive =
      !document.expenseId &&
      !(parent === 'loadId' ? document.tripId : document.loadId);
    const removable = documentLifecycle(document).delete.allowed;
    await tx.document.update({
      where: { companyId_id: { companyId: a.companyId, id: document.id } },
      data: {
        [parent]: null,
        ...(exclusive && !document.deletedAt
          ? removable
            ? { deletedAt: new Date(), deletedByUserId: a.id }
            : { status: DocumentStatus.ARCHIVED }
          : {}),
      },
    });
    await audit.write(tx, a, 'Document', document.id, 'PARENT_DELETED', {
      oldValue: {
        [parent]: id,
        status: document.status,
        storageKey: document.storageKey,
      },
      newValue: { exclusive, archived: exclusive && !removable },
    });
  }
}
