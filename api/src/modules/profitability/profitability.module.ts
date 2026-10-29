import {
  Controller,
  Get,
  Inject,
  Module,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AreaAccess,
  CurrentUser,
} from '../../common/decorators/current-user.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { Actor } from '../auth/actor.js';
import { ProfitabilityService } from './profitability.service.js';
@ApiTags('profitability')
@ApiBearerAuth()
@AreaAccess('reports')
@Controller('profitability')
class ProfitabilityController {
  constructor(
    @Inject(ProfitabilityService)
    private readonly service: ProfitabilityService,
  ) {}
  @Get('overview') overview(@CurrentUser() a: Actor, @Query() q: ListQuery) {
    return this.service.overview(a, q);
  }
  @Get('trips/:id') trip(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.trip(a, id);
  }
  @Get('trucks/:id') truck(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ListQuery,
  ) {
    return this.service.truck(a, id, q);
  }
  @Get('customers/:id') customer(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ListQuery,
  ) {
    return this.service.customer(a, id, q);
  }
}
@Module({
  controllers: [ProfitabilityController],
  providers: [ProfitabilityService],
  exports: [ProfitabilityService],
})
export class ProfitabilityModule {}
