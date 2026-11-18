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
  /** List Trip records for the authenticated company under dispatch permissions; apply validated filters server-side. */
  @Get('') list(@CurrentUser() a: Actor, @Query() q: TripQuery) {
    return this.service.list(a, q);
  }
  /** Return filtered Trip totals within the authenticated company, using the same read rules as the list. */
  @Get('stats') stats(@CurrentUser() a: Actor, @Query() q: TripQuery) {
    return this.service.stats(a, q);
  }
  /** Return company-scoped Trip detail; cross-company IDs are unavailable. */
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
  }
  /** Create a Trip using the validated form DTO. The service atomically validates lifecycle requirements, references, financial dependencies, and audit writes. */
  @Post('') create(@CurrentUser() a: Actor, @Body() d: CreateTripDto) {
    return this.service.create(a, d);
  }
  /** Apply an audited Trip form correction, including editable operational status or associations. The service enforces financial protections and concurrency before committing. */
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateTripDto,
  ) {
    return this.service.update(a, id, d);
  }
  /** Preview Trip form corrections by rolling back the real transaction; the eventual save must pass the same checks again. */
  @Post(':id/correction-preview') previewCorrection(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateTripDto,
  ) {
    return this.service.previewCorrection(a, id, d);
  }
  /** Delegate legacy date corrections to the shared Trip update workflow and its accounting safeguards. */
  @Patch(':id/actual-dates') actualDates(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: TripActualDatesDto,
  ) {
    return this.service.updateActualDates(a, id, d);
  }
  /** Assign a Load to a planned or in-progress Trip without changing the Trip status. Completed historical creation uses the create endpoint. */
  @Post(':id/loads') addLoad(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: AddTripLoadDto,
  ) {
    return this.dispatch.dispatch(a, d.loadId, { tripId: id });
  }
  /** Remove the specified assignment after server-side financial checks, retaining Trip values and audit evidence. */
  @Delete(':id/loads/:loadId') removeLoad(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('loadId', ParseUUIDPipe) loadId: string,
  ) {
    return this.dispatch.remove(a, loadId, id);
  }
  /** Delete a Trip only when server-side dependency rules allow it. Protected financial records and audit history are retained. */
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
  }
  /** Cancel aborted Trip work through the service’s audited lifecycle and financial guards. */
  @Post(':id/cancel') cancel(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: CancelTripDto,
  ) {
    return this.service.cancel(a, id, d);
  }
  /** Start a planned Trip with required execution data; preserve linked Load statuses. */
  @Post(':id/start') start(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: StartTripDto,
  ) {
    return this.service.startTrip(a, id, d);
  }
  /** Complete a Trip with explicit freight outcomes, committing eligible pay and per diem atomically. */
  @Post(':id/complete') complete(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: CompleteTripDto,
  ) {
    return this.service.completeTrip(a, id, d);
  }
  /** Correct readings through the common Trip correction service; protected pay and later readings may block the change. */
  @Patch(':id/odometers') odometers(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: TripOdometersDto,
  ) {
    return this.service.correctOdometers(a, id, d);
  }
  /** Record an explicit Load delivery on this Trip assignment without changing Trip status. */
  @Post(':id/loads/:loadId/deliver') deliver(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('loadId', ParseUUIDPipe) loadId: string,
  ) {
    return this.service.deliverLoad(a, id, loadId);
  }
  /** Read existing Trip financial summaries inside the authenticated company; provisional completion readings are not finalized mileage. */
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
