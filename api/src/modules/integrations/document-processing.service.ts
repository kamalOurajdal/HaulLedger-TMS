import {
  Injectable,
  Inject,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { decimal } from '../../common/domain/money.js';
import {
  DocumentExtractionProvider,
  type IntegrationContext,
} from './providers.js';
/** Suitable for a future queue consumer: extraction suggests fields and never commits financial records. */
@Injectable()
export class DocumentProcessingService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Optional()
    @Inject(DocumentExtractionProvider)
    private readonly extraction?: DocumentExtractionProvider,
  ) {}
  async process(context: IntegrationContext, inboxId: string) {
    if (!this.extraction)
      throw new ServiceUnavailableException(
        'Document extraction provider is not configured.',
      );
    const item = found(
      await this.db.inboxItem.findFirst({
        where: { companyId: context.companyId, id: inboxId },
      }),
      'Inbox item',
    );
    invariant(
      item.documentId && ['NEW', 'NEEDS_REVIEW'].includes(item.status),
      'INVALID_STATE',
      'This inbox item cannot be extracted.',
    );
    const fields = await this.extraction.extract(context, item.documentId);
    return this.db.transaction(async (tx) => {
      const current = found(
        await tx.inboxItem.findFirst({
          where: { companyId: context.companyId, id: inboxId },
        }),
        'Inbox item',
      );
      invariant(
        current.updatedAt.getTime() === item.updatedAt.getTime(),
        'CONCURRENT_CHANGE',
        'Inbox item changed while extraction was running.',
      );
      for (const field of fields) {
        invariant(
          decimal(field.confidence).gte(0) && decimal(field.confidence).lte(1),
          'INVALID_EXTRACTION',
          'Confidence must be between zero and one.',
          422,
        );
        const existing = await tx.extractionResult.findUnique({
          where: {
            companyId_inboxItemId_field: {
              companyId: context.companyId,
              inboxItemId: inboxId,
              field: field.field,
            },
          },
        });
        if (existing?.confirmed) continue;
        await tx.extractionResult.upsert({
          where: {
            companyId_inboxItemId_field: {
              companyId: context.companyId,
              inboxItemId: inboxId,
              field: field.field,
            },
          },
          create: {
            companyId: context.companyId,
            inboxItemId: inboxId,
            field: field.field,
            extractedValue: field.value,
            confidence: field.confidence,
          },
          update: {
            extractedValue: field.value,
            confidence: field.confidence,
            confirmed: false,
          },
        });
      }
      return tx.inboxItem.update({
        where: { companyId_id: { companyId: context.companyId, id: inboxId } },
        data: { status: 'NEEDS_REVIEW' },
      });
    });
  }
}
