import { LifecycleReasonDto } from '../../common/dto/lifecycle.dto.js';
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
import { MaintenanceScheduleStatus } from './maintenance.enums.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { Actor } from '../auth/actor.js';
import { ExpensesModule } from '../expenses/expenses.module.js';
import {
  CreateMaintenanceDto,
  CreateScheduleDto,
  UpdateMaintenanceDto,
  UpdateScheduleDto,
} from './maintenance.dto.js';
import { MaintenanceService } from './maintenance.service.js';
@ApiTags('maintenance')
@ApiBearerAuth()
@AreaAccess('accounting')
@Controller('maintenance')
export class MaintenanceController {
  constructor(
    @Inject(MaintenanceService) private readonly service: MaintenanceService,
  ) {}
  @Get('') list(@CurrentUser() a: Actor, @Query() q: ListQuery) {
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
  @Post(':id/void') voidRecord(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: LifecycleReasonDto,
  ) {
    return this.service.void(a, id, d.reason);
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
  @Get() list(@CurrentUser() a: Actor, @Query() q: ListQuery) {
    return this.service.schedules(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.maintenanceScheduleDetail(a, id);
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
    return this.service.updateSchedule(a, id, {
      status: MaintenanceScheduleStatus.INACTIVE,
    });
  }
}
@Module({
  imports: [ExpensesModule],
  controllers: [MaintenanceController, MaintenanceSchedulesController],
  providers: [MaintenanceService],
  exports: [MaintenanceService],
})
export class MaintenanceModule {}
