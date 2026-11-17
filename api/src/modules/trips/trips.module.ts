import {
  CancelTripDto,
  AddTripLoadDto,
  CreateTripDto,
  StartTripDto,
  CompleteTripDto,
  TripOdometersDto,
  TripActualDatesDto,
  TripQuery,
  UpdateTripDto,
} from './trips.dto.js';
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
import { PerDiemsModule } from '../per-diems/per-diems.module.js';
import { ProfitabilityModule } from '../profitability/profitability.module.js';
import { ProfitabilityService } from '../profitability/profitability.service.js';
import { DispatchService } from './dispatch.service.js';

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
  @Post(':id/correction-preview') previewCorrection(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateTripDto,
  ) {
    return this.service.previewCorrection(a, id, d);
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
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
  }
  @Post(':id/cancel') cancel(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: CancelTripDto,
  ) {
    return this.service.cancel(a, id, d);
  }
  @Post(':id/start') start(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: StartTripDto,
  ) {
    return this.service.startTrip(a, id, d);
  }
  @Post(':id/complete') complete(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: CompleteTripDto,
  ) {
    return this.service.completeTrip(a, id, d);
  }
  @Post(':id/reopen') reopen(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.reopen(a, id);
  }
  @Patch(':id/odometers') odometers(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: TripOdometersDto,
  ) {
    return this.service.correctOdometers(a, id, d);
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
  imports: [ProfitabilityModule, PerDiemsModule],
  controllers: [TripsController],
  providers: [TripsService, DispatchService],
  exports: [TripsService, DispatchService],
})
export class TripsModule {}
