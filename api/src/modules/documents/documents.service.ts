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
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.document, documentWhere(a, q), q, {
      ...documentReadOptions,
    });
  }
  async get(a: Actor, id: string) {
    return found(
      await this.db.document.findFirst({
        where: { companyId: a.companyId, id },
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
        'INVALID_STORAGE_KEY',
        'Storage keys must use the company UUID prefix and cannot contain traversal segments.',
        422,
      );
      await validateReferences(tx, a.companyId, d);
      return tx.document.create({ data: { ...d, companyId: a.companyId } });
    });
  }
  update(a: Actor, id: string, d: UpdateDocumentDto) {
    return this.db.transaction(async (tx) => {
      found(
        await tx.document.findFirst({ where: { companyId: a.companyId, id } }),
        'Document',
      );
      await validateReferences(tx, a.companyId, d);
      return tx.document.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: d,
      });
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
