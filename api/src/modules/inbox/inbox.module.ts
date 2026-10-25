import {
  Module,
  Injectable,
  Inject,
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Text, Id, Choice, Bool } from '../../common/dto/fields.js';
import { InboxSource, InboxStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import {
  CurrentUser,
  AreaAccess,
} from '../../common/decorators/current-user.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { PageQuery, pageArgs, paged } from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
export class CreateInboxDto {
  @Choice(InboxSource, true) source: InboxSource;
  @Text(false, 50000) rawText?: string;
  @Id() documentId?: string;
}
export class UpdateInboxDto {
  @Choice(InboxStatus, true) status: InboxStatus;
}
export class ConfirmExtractionDto {
  @Text(true, 5000) value: string;
  @Bool() confirmed?: boolean;
}
@Injectable()
export class InboxService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  async list(a: Actor, q: PageQuery) {
    const where = { companyId: a.companyId };
    const [rows, total] = await Promise.all([
      this.db.inboxItem.findMany({ where, ...pageArgs(q) }),
      this.db.inboxItem.count({ where }),
    ]);
    return paged(rows, total, q);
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
      if (d.status === 'PROCESSED')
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
}
@ApiTags('inbox')
@ApiBearerAuth()
@AreaAccess('documents')
@Controller('inbox')
class InboxController {
  constructor(@Inject(InboxService) private readonly service: InboxService) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: PageQuery) {
    return this.service.list(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(a, id);
  }
  @Post() create(@CurrentUser() a: Actor, @Body() d: CreateInboxDto) {
    return this.service.create(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateInboxDto,
  ) {
    return this.service.update(a, id, d);
  }
  @Patch(':id/extractions/:fieldId') confirm(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fieldId', ParseUUIDPipe) fieldId: string,
    @Body() d: ConfirmExtractionDto,
  ) {
    return this.service.confirm(a, id, fieldId, d);
  }
}
@Module({ controllers: [InboxController], providers: [InboxService] })
export class InboxModule {}
