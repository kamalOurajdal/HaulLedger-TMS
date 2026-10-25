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
  CreateMaintenanceDto,
  UpdateMaintenanceDto,
  CreateScheduleDto,
  UpdateScheduleDto,
} from './maintenance.dto.js';
import { ExpensesModule } from '../expenses/expenses.module.js';
import { MaintenanceService } from './maintenance.service.js';
@ApiTags('maintenance')
@ApiBearerAuth()
@AreaAccess('accounting')
@Controller('maintenance')
export class MaintenanceController {
  constructor(
    @Inject(MaintenanceService) private readonly service: MaintenanceService,
  ) {}
  @Get('') list(@CurrentUser() a: Actor, @Query() q: PageQuery) {
    return this.service.list(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(a, id);
  }
  @Post('') create(@CurrentUser() a: Actor, @Body() d: CreateMaintenanceDto) {
    return this.service.create(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateMaintenanceDto,
  ) {
    return this.service.update(a, id, d);
  }
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
  }
}
@ApiTags('maintenance-schedules')
@ApiBearerAuth()
@AreaAccess('accounting')
@Controller('maintenance-schedules')
class MaintenanceSchedulesController {
  constructor(
    @Inject(MaintenanceService) private readonly service: MaintenanceService,
  ) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: PageQuery) {
    return this.service.schedules(a, q);
  }
  @Post() create(@CurrentUser() a: Actor, @Body() d: CreateScheduleDto) {
    return this.service.createSchedule(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateScheduleDto,
  ) {
    return this.service.updateSchedule(a, id, d);
  }
  @Delete(':id') disable(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.updateSchedule(a, id, { status: 'INACTIVE' });
  }
}
@Module({
  imports: [ExpensesModule],
  controllers: [MaintenanceController, MaintenanceSchedulesController],
  providers: [MaintenanceService],
  exports: [MaintenanceService],
})
export class MaintenanceModule {}
