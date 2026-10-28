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
import { ProfitabilityModule } from '../profitability/profitability.module.js';
import { ProfitabilityService } from '../profitability/profitability.service.js';
import { DispatchService } from '../trips/dispatch.service.js';
import { DispatchDto } from '../trips/trips.dto.js';
import { TripsModule } from '../trips/trips.module.js';
import { CreateLoadDto, LoadQuery, UpdateLoadDto } from './loads.dto.js';
import { LoadsService } from './loads.service.js';
@ApiTags('loads')
@ApiBearerAuth()
@AreaAccess('dispatch')
@Controller('loads')
export class LoadsController {
  constructor(
    @Inject(LoadsService) private readonly service: LoadsService,
    @Inject(DispatchService) private readonly dispatch: DispatchService,
    @Inject(ProfitabilityService)
    private readonly profits: ProfitabilityService,
  ) {}

  @Get('') list(@CurrentUser() a: Actor, @Query() q: LoadQuery) {
    return this.service.list(a, q);
  }

  @Get('stats') stats(@CurrentUser() a: Actor, @Query() q: LoadQuery) {
    return this.service.stats(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
  }

  @Post('') create(@CurrentUser() a: Actor, @Body() d: CreateLoadDto) {
    return this.service.create(a, d);
  }

  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateLoadDto,
  ) {
    return this.service.update(a, id, d);
  }

  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
  }

  @Post(':id/dispatch') dispatchLoad(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: DispatchDto,
  ) {
    return this.dispatch.dispatch(a, id, d);
  }

  @Post(':id/reassign') reassign(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: DispatchDto,
  ) {
    return this.dispatch.dispatch(a, id, d, true);
  }

  @Delete(':id/dispatch') removeDispatch(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.dispatch.remove(a, id);
  }

  @Get(':id/profitability') profitability(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.profits.load(a, id);
  }
}
@Module({
  imports: [TripsModule, ProfitabilityModule],
  controllers: [LoadsController],
  providers: [LoadsService],
  exports: [LoadsService],
})
export class LoadsModule {}
