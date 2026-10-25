import {
  Module,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  Inject,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  AreaAccess,
} from '../../common/decorators/current-user.js';
import type { Actor } from '../auth/actor.js';
import {
  CreateSettlementDto,
  UpdateSettlementDto,
  SettlementQuery,
  SettlementPreviewQuery,
  PaySettlementDto,
} from './settlements.dto.js';
import { SettlementsService } from './settlements.service.js';
@ApiTags('settlements')
@ApiBearerAuth()
@AreaAccess('accounting')
@Controller('settlements')
export class SettlementsController {
  constructor(
    @Inject(SettlementsService) private readonly service: SettlementsService,
  ) {}
  @Get('') list(@CurrentUser() a: Actor, @Query() q: SettlementQuery) {
    return this.service.list(a, q);
  }
  @Get('preview') preview(
    @CurrentUser() a: Actor,
    @Query() q: SettlementPreviewQuery,
  ) {
    return this.service.preview(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(a, id);
  }
  @Post('') create(@CurrentUser() a: Actor, @Body() d: CreateSettlementDto) {
    return this.service.create(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateSettlementDto,
  ) {
    return this.service.update(a, id, d);
  }
  @Post(':id/approve') approve(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.transition(a, id, 'APPROVED');
  }
  @Post(':id/pay') pay(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: PaySettlementDto,
  ) {
    return this.service.transition(a, id, 'PAID', d.paidDate);
  }
  @Post(':id/void') voidSettlement(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.transition(a, id, 'VOID');
  }
  @Delete(':id') voidDraft(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.transition(a, id, 'VOID');
  }
}
@Module({
  imports: [],
  controllers: [SettlementsController],
  providers: [SettlementsService],
  exports: [SettlementsService],
})
export class SettlementsModule {}
