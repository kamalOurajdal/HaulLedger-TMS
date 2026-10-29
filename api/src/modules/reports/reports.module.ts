import { Controller, Get, Inject, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AreaAccess,
  CurrentUser,
} from '../../common/decorators/current-user.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { Actor } from '../auth/actor.js';
import { ProfitabilityModule } from '../profitability/profitability.module.js';
import { ProfitabilityService } from '../profitability/profitability.service.js';
@ApiTags('reports')
@ApiBearerAuth()
@AreaAccess('reports')
@Controller('reports')
class ReportsController {
  constructor(
    @Inject(ProfitabilityService)
    private readonly profits: ProfitabilityService,
  ) {}
  @Get('profitability') profitability(
    @CurrentUser() a: Actor,
    @Query() q: ListQuery,
  ) {
    return this.profits.overview(a, q);
  }
}
@Module({
  imports: [ProfitabilityModule],
  controllers: [ReportsController],
})
export class ReportsModule {}
