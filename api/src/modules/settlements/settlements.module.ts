import { LifecycleReasonDto } from '../../common/dto/lifecycle.dto.js';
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
import type { Actor } from '../auth/actor.js';
import {
  CreateSettlementDto,
  PaySettlementDto,
  SettlementPreviewQuery,
  SettlementQuery,
  UpdateSettlementDto,
} from './settlements.dto.js';
import { SettlementStatus } from './settlements.enums.js';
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
  @Get('stats') stats(@CurrentUser() a: Actor, @Query() q: SettlementQuery) {
    return this.service.stats(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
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
    return this.service.transition(a, id, SettlementStatus.APPROVED);
  }
  @Post(':id/pay') pay(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: PaySettlementDto,
  ) {
    return this.service.transition(a, id, SettlementStatus.PAID, d.paidDate);
  }
  @Post(':id/void') voidSettlement(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: LifecycleReasonDto,
  ) {
    return this.service.transition(
      a,
      id,
      SettlementStatus.VOID,
      undefined,
      d.reason,
    );
  }
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
  }
}
@Module({
  imports: [],
  controllers: [SettlementsController],
  providers: [SettlementsService],
  exports: [SettlementsService],
})
export class SettlementsModule {}
