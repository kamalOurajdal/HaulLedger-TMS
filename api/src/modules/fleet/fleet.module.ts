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
import { PageQuery } from '../../common/dto/query.dto.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { Actor } from '../auth/actor.js';
import { PerDiemsModule } from '../per-diems/per-diems.module.js';
import { ProfitabilityModule } from '../profitability/profitability.module.js';
import { DriversService } from './drivers.service.js';
import {
  CreateDriverDto,
  CreateTrailerDto,
  CreateTruckDto,
  UpdateDriverDto,
  UpdateTrailerDto,
  UpdateTruckDto,
} from './fleet.dto.js';
import { AssetStatus, DriverStatus } from './fleet.enums.js';
import { TrailersService } from './trailers.service.js';
import { TrucksService } from './trucks.service.js';
@ApiTags('trucks')
@ApiBearerAuth()
@AreaAccess('dispatch')
@Controller('trucks')
export class TruckController {
  constructor(@Inject(TrucksService) private readonly service: TrucksService) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: ListQuery) {
    return this.service.list(a, q);
  }
  @Get('stats') stats(@CurrentUser() a: Actor, @Query() q: ListQuery) {
    return this.service.stats(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
  }
  @Post() create(@CurrentUser() a: Actor, @Body() d: CreateTruckDto) {
    return this.service.createTruck(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateTruckDto,
  ) {
    return this.service.updateTruck(a, id, d);
  }
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
  }
  @Post(':id/activate') activate(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.updateTruck(a, id, { status: AssetStatus.AVAILABLE });
  }
  @Post(':id/deactivate') deactivate(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.updateTruck(a, id, {
      status: AssetStatus.OUT_OF_SERVICE,
    });
  }
}
@ApiTags('trailers')
@ApiBearerAuth()
@AreaAccess('dispatch')
@Controller('trailers')
export class TrailerController {
  constructor(
    @Inject(TrailersService) private readonly service: TrailersService,
  ) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: ListQuery) {
    return this.service.list(a, q);
  }
  @Get('stats') stats(@CurrentUser() a: Actor, @Query() q: ListQuery) {
    return this.service.stats(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
  }
  @Post() create(@CurrentUser() a: Actor, @Body() d: CreateTrailerDto) {
    return this.service.createTrailer(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateTrailerDto,
  ) {
    return this.service.updateTrailer(a, id, d);
  }
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
  }
  @Post(':id/activate') activate(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.updateTrailer(a, id, { status: AssetStatus.AVAILABLE });
  }
  @Post(':id/deactivate') deactivate(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.updateTrailer(a, id, {
      status: AssetStatus.OUT_OF_SERVICE,
    });
  }
}
@ApiTags('drivers')
@ApiBearerAuth()
@AreaAccess('dispatch')
@Controller('drivers')
export class DriverController {
  constructor(
    @Inject(DriversService) private readonly service: DriversService,
  ) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: ListQuery) {
    return this.service.list(a, q);
  }
  @Get('stats') stats(@CurrentUser() a: Actor, @Query() q: ListQuery) {
    return this.service.stats(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
  }
  @Post() create(@CurrentUser() a: Actor, @Body() d: CreateDriverDto) {
    return this.service.createDriver(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateDriverDto,
  ) {
    return this.service.updateDriver(a, id, d);
  }
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
  }
  @Post(':id/activate') activate(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.updateDriver(a, id, { status: DriverStatus.ACTIVE });
  }
  @Post(':id/deactivate') deactivate(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.updateDriver(a, id, { status: DriverStatus.INACTIVE });
  }
  @Get(':id/trips') driverTrips(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PageQuery,
  ) {
    return this.service.driverTrips(a, id, q);
  }
  @Get(':id/settlements') driverSettlements(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PageQuery,
  ) {
    return this.service.driverSettlements(a, id, q);
  }
  @Get(':id/expenses') driverExpenses(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PageQuery,
  ) {
    return this.service.driverExpenses(a, id, q);
  }
  @Get(':id/per-diems') driverPerDiems(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PageQuery,
  ) {
    return this.service.driverPerDiems(a, id, q);
  }
}
@Module({
  imports: [PerDiemsModule, ProfitabilityModule],
  controllers: [TruckController, TrailerController, DriverController],
  providers: [TrucksService, TrailersService, DriversService],
  exports: [TrucksService, TrailersService, DriversService],
})
export class FleetModule {}
