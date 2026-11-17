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
  RecordPeriodPayDto,
  CorrectEarningDto,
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
  @Post('earnings') recordPeriodPay(
    @CurrentUser() a: Actor,
    @Body() d: RecordPeriodPayDto,
  ) {
    return this.service.recordPeriodPay(a, d);
  }
  @Patch('earnings/:id') correctEarning(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: CorrectEarningDto,
  ) {
    return this.service.correctEarning(a, id, d);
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
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.delete(a, id);
  }
}
@Module({
  imports: [],
  controllers: [SettlementsController],
  providers: [SettlementsService],
  exports: [SettlementsService],
})
export class SettlementsModule {}
