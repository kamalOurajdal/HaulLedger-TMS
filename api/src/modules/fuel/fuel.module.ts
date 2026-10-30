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
import type { Actor } from '../auth/actor.js';
import { ExpensesModule } from '../expenses/expenses.module.js';
import { CreateFuelDto, FuelQuery, UpdateFuelDto } from './fuel.dto.js';
import { FuelService } from './fuel.service.js';
@ApiTags('fuel')
@ApiBearerAuth()
@AreaAccess('accounting')
@Controller('fuel')
export class FuelController {
  constructor(@Inject(FuelService) private readonly service: FuelService) {}
  @Get('') list(@CurrentUser() a: Actor, @Query() q: FuelQuery) {
    return this.service.list(a, q);
  }
  @Get('stats') stats(@CurrentUser() a: Actor, @Query() q: FuelQuery) {
    return this.service.stats(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
  }
  @Post('') create(@CurrentUser() a: Actor, @Body() d: CreateFuelDto) {
    return this.service.create(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateFuelDto,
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
@Module({
  imports: [ExpensesModule],
  controllers: [FuelController],
  providers: [FuelService],
  exports: [FuelService],
})
export class FuelModule {}
