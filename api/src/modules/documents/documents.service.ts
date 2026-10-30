import { ErrorCode } from '../../common/domain/error-code.js';
import { DocumentStatus } from './documents.enums.js';
import { assertEligible } from '../../common/domain/lifecycle.js';
import {
  documentLifecycle,
  documentLifecycleInclude,
} from './documents.lifecycle.js';
import { AuditService } from '../../database/audit.service.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { readDetail, readPage } from '../../common/query/read-model.js';
import { PrismaService } from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import type { Actor } from '../auth/actor.js';
import { CreateDocumentDto, UpdateDocumentDto } from './documents.dto.js';
import { documentReadOptions, documentWhere } from './documents.read-model.js';
@Injectable()
export class DocumentsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.document, documentWhere(a, q), q, {
      ...documentReadOptions,
    });
  }
  async get(a: Actor, id: string) {
    return found(
      await this.db.document.findFirst({
        where: { companyId: a.companyId, id, deletedAt: null },
      }),
      'Document',
    );
  }
  create(a: Actor, d: CreateDocumentDto) {
    return this.db.transaction(async (tx) => {
      invariant(
        d.storageKey.startsWith(`${a.companyId}/`) &&
          !d.storageKey.includes('..') &&
          !d.storageKey.includes('\\'),
        ErrorCode.INVALID_STORAGE_KEY,
        'Storage keys must use the company UUID prefix and cannot contain traversal segments.',
        422,
      );
      await validateReferences(tx, a.companyId, d);
      return tx.document.create({ data: { ...d, companyId: a.companyId } });
    });
  }
  update(a: Actor, id: string, d: UpdateDocumentDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.document.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: documentLifecycleInclude,
        }),
        'Document',
      );
      invariant(
        d.status !== DocumentStatus.ARCHIVED,
        ErrorCode.DOCUMENT_WORKFLOW_REQUIRED,
        'Use Archive Document to preserve its audit history.',
      );
      if (!documentLifecycle(old).delete.allowed) {
        invariant(
          (!d.status || d.status === old.status) &&
            (!d.loadId || d.loadId === old.loadId) &&
            (!d.tripId || d.tripId === old.tripId) &&
            (!d.expenseId || d.expenseId === old.expenseId) &&
            (!d.type || d.type === old.type),
          ErrorCode.DOCUMENT_RETENTION,
          'Protected documents cannot be reclassified or moved to another business record.',
        );
      }
      await validateReferences(tx, a.companyId, d);
      return tx.document.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: d,
      });
    });
  }

  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const row = found(
        await tx.document.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: documentLifecycleInclude,
        }),
        'Document',
      );
      assertEligible(documentLifecycle(row).delete);
      const saved = await tx.document.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { deletedAt: new Date(), deletedByUserId: a.id },
      });
      // Keep storage objects; removal never destroys retained evidence or a parent record.
      await this.audit.write(tx, a, 'Document', id, 'DOCUMENT_DELETED');
      return saved;
    });
  }
  archive(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const row = found(
        await tx.document.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: documentLifecycleInclude,
        }),
        'Document',
      );
      const available = documentLifecycle(row).archive;
      invariant(
        available,
        ErrorCode.ALREADY_ARCHIVED,
        'This record is already archived.',
      );
      assertEligible(available);
      const saved = await tx.document.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { status: DocumentStatus.ARCHIVED },
      });
      await this.audit.write(tx, a, 'Document', id, 'DOCUMENT_ARCHIVED', {
        oldValue: { status: row.status },
      });
      return saved;
    });
  }

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.document,
      { ...documentWhere(a, new ListQuery()), id },
      { ...documentReadOptions },
    );
  }
}
