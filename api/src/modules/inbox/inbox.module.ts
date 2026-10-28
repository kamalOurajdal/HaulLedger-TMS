import {
  Body,
  Controller,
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
import {
  ConfirmExtractionDto,
  CreateInboxDto,
  UpdateInboxDto,
} from './inbox.dto.js';
import { InboxService } from './inbox.service.js';

@ApiTags('inbox')
@ApiBearerAuth()
@AreaAccess('documents')
@Controller('inbox')
class InboxController {
  constructor(@Inject(InboxService) private readonly service: InboxService) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: ListQuery) {
    return this.service.list(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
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
@Module({
  controllers: [InboxController],
  providers: [InboxService],
  exports: [InboxService],
})
export class InboxModule {}
