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
import { DispatchService } from '../trips/dispatch.service.js';
import { DispatchDto } from '../trips/trips.dto.js';
import { TripsModule } from '../trips/trips.module.js';
import { CreateLoadDto, LoadQuery, UpdateLoadDto } from './loads.dto.js';
import { LoadsService } from './loads.service.js';
@ApiTags('loads')
@ApiBearerAuth()
@AreaAccess('dispatch')
@Controller('loads')
export class LoadsController {
  constructor(
    @Inject(LoadsService) private readonly service: LoadsService,
    @Inject(DispatchService) private readonly dispatch: DispatchService,
  ) {}

  /** List Load records for the authenticated company under dispatch permissions; apply validated filters server-side. */
  @Get('') list(@CurrentUser() a: Actor, @Query() q: LoadQuery) {
    return this.service.list(a, q);
  }

  /** Return filtered Load totals within the authenticated company, using the same read rules as the list. */
  @Get('stats') stats(@CurrentUser() a: Actor, @Query() q: LoadQuery) {
    return this.service.stats(a, q);
  }
  /** Return company-scoped Load detail; cross-company IDs are unavailable. */
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
  }

  /** Create a Load using the validated form DTO. The service atomically validates lifecycle requirements, references, financial dependencies, and audit writes. */
  @Post('') create(@CurrentUser() a: Actor, @Body() d: CreateLoadDto) {
    return this.service.create(a, d);
  }

  /** Apply an audited Load form correction, including editable operational status or associations. The service enforces financial protections and concurrency before committing. */
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateLoadDto,
  ) {
    return this.service.update(a, id, d);
  }

  /** Delete a Load only when server-side dependency rules allow it. Protected financial records and audit history are retained. */
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
  }

  /** Cancel aborted Load work through the service’s audited lifecycle and financial guards. */
  @Post(':id/cancel') cancel(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.cancel(a, id);
  }

  /** Assign freight or create its Trip transactionally, validating company references, assignment conflicts, and protected compensation. */
  @Post(':id/dispatch') dispatchLoad(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: DispatchDto,
  ) {
    return this.dispatch.dispatch(a, id, d);
  }

  /** Move an eligible existing assignment transactionally after financial and execution-history checks. */
  @Post(':id/reassign') reassign(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: DispatchDto,
  ) {
    return this.dispatch.dispatch(a, id, d, true);
  }

  /** Remove the current freight assignment through the same financial guards as Trip assignment removal. */
  @Delete(':id/dispatch') removeDispatch(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.dispatch.remove(a, id);
  }
}
@Module({
  imports: [TripsModule],
  controllers: [LoadsController],
  providers: [LoadsService],
  exports: [LoadsService],
})
export class LoadsModule {}
