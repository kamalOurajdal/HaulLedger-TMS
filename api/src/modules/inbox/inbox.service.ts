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
import { inboxReadOptions, inboxWhere } from './inbox.read-model.js';
@Injectable()
export class InboxService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.inboxItem, inboxWhere(a, q), q, {
      ...inboxReadOptions,
    });
  }
  async get(a: Actor, id: string) {
    return found(
      await this.db.inboxItem.findFirst({
        where: { companyId: a.companyId, id },
        include: { extractionResult_inboxItem: true, document: true },
      }),
      'Inbox item',
    );
  }
  create(a: Actor, d: CreateInboxDto) {
    return this.db.transaction(async (tx) => {
      invariant(
        d.rawText || d.documentId,
        'VALIDATION_ERROR',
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
          where: { companyId: a.companyId, id },
          include: { extractionResult_inboxItem: true },
        }),
        'Inbox item',
      );
      if (d.status === InboxStatus.PROCESSED)
        invariant(
          old.extractionResult_inboxItem.every((v) => v.confirmed),
          'UNCONFIRMED_EXTRACTION',
          'Confirm extracted fields before marking the item processed.',
        );
      return tx.inboxItem.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: d,
      });
    });
  }
  confirm(a: Actor, id: string, fieldId: string, d: ConfirmExtractionDto) {
    return this.db.transaction(async (tx) => {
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

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.inboxItem,
      { ...inboxWhere(a, new ListQuery()), id },
      { ...inboxReadOptions },
    );
  }
}
