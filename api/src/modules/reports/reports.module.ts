import { Module, Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  AreaAccess,
} from '../../common/decorators/current-user.js';
import { ProfitabilityService } from '../profitability/profitability.service.js';
import { ProfitabilityModule } from '../profitability/profitability.module.js';
import { IftaModule, IftaService, QuarterQuery } from '../ifta/ifta.module.js';
import type { Actor } from '../auth/actor.js';
@ApiTags('reports')
@ApiBearerAuth()
@AreaAccess('reports')
@Controller('reports')
class ReportsController {
  constructor(
    @Inject(ProfitabilityService)
    private readonly profits: ProfitabilityService,
    @Inject(IftaService) private readonly ifta: IftaService,
  ) {}
  @Get('profitability') profitability(@CurrentUser() a: Actor) {
    return this.profits.overview(a);
  }
  @Get('ifta') mileage(@CurrentUser() a: Actor, @Query() q: QuarterQuery) {
    return this.ifta.summary(a, q);
  }
}
@Module({
  imports: [ProfitabilityModule, IftaModule],
  controllers: [ReportsController],
})
export class ReportsModule {}
