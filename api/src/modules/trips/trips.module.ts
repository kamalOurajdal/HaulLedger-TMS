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
import { ExpensesModule } from '../expenses/expenses.module.js';
import { PerDiemsModule } from '../per-diems/per-diems.module.js';
import { ProfitabilityModule } from '../profitability/profitability.module.js';
import { ProfitabilityService } from '../profitability/profitability.service.js';
import { DispatchService } from './dispatch.service.js';
import { TripRouteService } from './trip-route.service.js';
import {
  AddTripLoadDto,
  CreateTripDto,
  CreateTripStopDto,
  ReorderStopsDto,
  TripActualDatesDto,
  TripQuery,
  UpdateSegmentDto,
  UpdateTripDto,
  UpdateTripStopDto,
} from './trips.dto.js';
import { TripsService } from './trips.service.js';
@ApiTags('trips')
@ApiBearerAuth()
@AreaAccess('dispatch')
@Controller('trips')
export class TripsController {
  constructor(
    @Inject(TripsService) private readonly service: TripsService,
    @Inject(DispatchService) private readonly dispatch: DispatchService,
    @Inject(ProfitabilityService)
    private readonly profits: ProfitabilityService,
  ) {}
  @Get('') list(@CurrentUser() a: Actor, @Query() q: TripQuery) {
    return this.service.list(a, q);
  }
  @Get('stats') stats(@CurrentUser() a: Actor, @Query() q: TripQuery) {
    return this.service.stats(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
  }
  @Post('') create(@CurrentUser() a: Actor, @Body() d: CreateTripDto) {
    return this.service.create(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateTripDto,
  ) {
    return this.service.update(a, id, d);
  }
  @Patch(':id/actual-dates') actualDates(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: TripActualDatesDto,
  ) {
    return this.service.updateActualDates(a, id, d);
  }
  @Post(':id/loads') addLoad(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: AddTripLoadDto,
  ) {
    return this.dispatch.dispatch(a, d.loadId, { tripId: id });
  }
  @Delete(':id/loads/:loadId') removeLoad(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('loadId', ParseUUIDPipe) loadId: string,
  ) {
    return this.dispatch.remove(a, loadId, id);
  }
  @Patch(':id/stops/reorder') reorder(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: ReorderStopsDto,
  ) {
    return this.service.reorder(a, id, d.stopIds);
  }
  @Patch(':id/segments/:segmentId') segment(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('segmentId', ParseUUIDPipe) segmentId: string,
    @Body() d: UpdateSegmentDto,
  ) {
    return this.service.segment(a, id, segmentId, d);
  }

  @Post(':id/stops') addStop(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: CreateTripStopDto,
  ) {
    return this.service.addStop(a, id, d);
  }
  @Patch(':id/stops/:stopId') updateStop(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('stopId', ParseUUIDPipe) stopId: string,
    @Body() d: UpdateTripStopDto,
  ) {
    return this.service.updateStop(a, id, stopId, d);
  }
  @Post(':id/loads/:loadId/deliver') deliver(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('loadId', ParseUUIDPipe) loadId: string,
  ) {
    return this.service.deliverLoad(a, id, loadId);
  }
  @Get(':id/profitability') profitability(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.profits.trip(a, id);
  }
}
@Module({
  imports: [ExpensesModule, ProfitabilityModule, PerDiemsModule],
  controllers: [TripsController],
  providers: [TripsService, TripRouteService, DispatchService],
  exports: [TripsService, TripRouteService, DispatchService],
})
export class TripsModule {}
