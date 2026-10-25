import {
  Module,
  Injectable,
  Inject,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, PartialType, OmitType } from '@nestjs/swagger';
import { Text, Id, Integer, Choice } from '../../common/dto/fields.js';
import { DocumentType, DocumentStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import {
  CurrentUser,
  AreaAccess,
} from '../../common/decorators/current-user.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { PageQuery, pageArgs, paged } from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
export class CreateDocumentDto {
  @Choice(DocumentType, true) type: DocumentType;
  @Text(true, 255) fileName: string;
  @Text(true, 1000) storageKey: string;
  @Text(false, 100) mimeType?: string;
  @Integer(false, 0, 104857600) size?: number;
  @Id() loadId?: string;
  @Id() tripId?: string;
  @Id() expenseId?: string;
}
export class UpdateDocumentDto extends PartialType(
  OmitType(CreateDocumentDto, ['storageKey', 'size', 'mimeType'] as const),
  { skipNullProperties: false },
) {
  @Choice(DocumentStatus) status?: DocumentStatus;
}
@Injectable()
export class DocumentsService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  async list(a: Actor, q: PageQuery) {
    const where = {
      companyId: a.companyId,
      tripId: q.tripId,
      status: { not: 'ARCHIVED' as const },
    };
    const [rows, total] = await Promise.all([
      this.db.document.findMany({ where, ...pageArgs(q) }),
      this.db.document.count({ where }),
    ]);
    return paged(rows, total, q);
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
}
@ApiTags('documents')
@ApiBearerAuth()
@AreaAccess('documents')
@Controller('documents')
class DocumentsController {
  constructor(
    @Inject(DocumentsService) private readonly service: DocumentsService,
  ) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: PageQuery) {
    return this.service.list(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(a, id);
  }
  @Post() create(@CurrentUser() a: Actor, @Body() d: CreateDocumentDto) {
    return this.service.create(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateDocumentDto,
  ) {
    return this.service.update(a, id, d);
  }
  @Delete(':id') archive(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.update(a, id, { status: 'ARCHIVED' });
  }
}
@Module({ controllers: [DocumentsController], providers: [DocumentsService] })
export class DocumentsModule {}
