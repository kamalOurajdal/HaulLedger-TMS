import { PerDiemsModule } from '../per-diems/per-diems.module.js';
import {
  Module,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  Inject,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  AreaAccess,
} from '../../common/decorators/current-user.js';
import type { Actor } from '../auth/actor.js';
import { PageQuery } from '../../common/dto/query.dto.js';
import {
  CreateTruckDto,
  UpdateTruckDto,
  CreateTrailerDto,
  UpdateTrailerDto,
  CreateDriverDto,
  UpdateDriverDto,
  AssetQuery,
  DriverQuery,
} from './fleet.dto.js';
import { FleetService } from './fleet.service.js';
@ApiTags('trucks')
@ApiBearerAuth()
@AreaAccess('dispatch')
@Controller('trucks')
export class TruckController {
  constructor(@Inject(FleetService) private readonly service: FleetService) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: AssetQuery) {
    return this.service.trucks(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.truck(a, id);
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
  @Delete(':id') deactivate(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.updateTruck(a, id, { status: 'OUT_OF_SERVICE' });
  }
}
@ApiTags('trailers')
@ApiBearerAuth()
@AreaAccess('dispatch')
@Controller('trailers')
export class TrailerController {
  constructor(@Inject(FleetService) private readonly service: FleetService) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: AssetQuery) {
    return this.service.trailers(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.trailer(a, id);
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
  @Delete(':id') deactivate(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.updateTrailer(a, id, { status: 'OUT_OF_SERVICE' });
  }
}
@ApiTags('drivers')
@ApiBearerAuth()
@AreaAccess('dispatch')
@Controller('drivers')
export class DriverController {
  constructor(@Inject(FleetService) private readonly service: FleetService) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: DriverQuery) {
    return this.service.drivers(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.driver(a, id);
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
  @Delete(':id') deactivate(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.updateDriver(a, id, { status: 'INACTIVE' });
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
  imports: [PerDiemsModule],
  controllers: [TruckController, TrailerController, DriverController],
  providers: [FleetService],
  exports: [FleetService],
})
export class FleetModule {}
