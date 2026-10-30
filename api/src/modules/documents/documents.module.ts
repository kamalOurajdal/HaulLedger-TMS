import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AreaAccess,
  CurrentUser,
} from '../../common/decorators/current-user.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { Actor } from '../auth/actor.js';
import { CreateDocumentDto, UpdateDocumentDto } from './documents.dto.js';
import { DocumentsService } from './documents.service.js';

@ApiTags('documents')
@ApiBearerAuth()
@AreaAccess('documents')
@Controller('documents')
class DocumentsController {
  constructor(
    @Inject(DocumentsService) private readonly service: DocumentsService,
  ) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: ListQuery) {
    return this.service.list(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
  }
  @Post() create(@CurrentUser() a: Actor, @Body() d: CreateDocumentDto) {
    return this.service.create(a, d);
  }
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateDocumentDto,
  ) {
    return this.service.update(a, id, d);
  }
  @Post(':id/archive') archive(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.archive(a, id);
  }
}
@Module({
  controllers: [DocumentsController],
  providers: [DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
