import {
  Module,
  Post,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Inject,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  AreaAccess,
} from '../../common/decorators/current-user.js';
import type { Actor } from '../auth/actor.js';
import { EstimateDto } from './estimate.dto.js';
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
  @Post('estimate') estimate(@CurrentUser() a: Actor, @Body() d: EstimateDto) {
    return this.service.estimate(a, d);
  }
  @Get('overview') overview(@CurrentUser() a: Actor) {
    return this.service.overview(a);
  }
  @Get('trips/:id') trip(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.trip(a, id);
  }
  @Get('loads/:id') load(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.load(a, id);
  }
  @Get('trucks/:id') truck(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.truck(a, id);
  }
  @Get('customers/:id') customer(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.customer(a, id);
  }
}
@Module({
  controllers: [ProfitabilityController],
  providers: [ProfitabilityService],
  exports: [ProfitabilityService],
})
export class ProfitabilityModule {}
