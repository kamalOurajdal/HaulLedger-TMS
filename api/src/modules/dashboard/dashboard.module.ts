import { Controller, Get, Inject, Module } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  AreaAccess,
  CurrentUser,
} from '../../common/decorators/current-user.js';
import type { Actor } from '../auth/actor.js';
import { LoadsModule } from '../loads/loads.module.js';
import { ProfitabilityModule } from '../profitability/profitability.module.js';
import { TripsModule } from '../trips/trips.module.js';
import { DashboardService } from './dashboard.service.js';
@ApiTags('dashboard')
@ApiBearerAuth()
@AreaAccess('dispatch')
@Controller('dashboard')
export class DashboardController {
  constructor(
    @Inject(DashboardService) private readonly service: DashboardService,
  ) {}
  @Get() get(@CurrentUser() a: Actor) {
    return this.service.get(a);
  }
}
@Module({
  imports: [ProfitabilityModule, LoadsModule, TripsModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
