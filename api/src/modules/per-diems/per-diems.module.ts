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
import { PerDiemPolicyService } from './per-diem-policy.service.js';
import { PerDiemSuggestionService } from './per-diem-suggestion.service.js';
import {
  BulkPerDiemDto,
  CompanyPerDiemPolicyDto,
  CreatePerDiemDto,
  DriverPerDiemConfigDto,
  GeneratePerDiemDto,
  PerDiemQuery,
  RejectPerDiemDto,
  UpdatePerDiemDto,
} from './per-diem.dto.js';
import { PerDiemAction } from './per-diems.enums.js';
import { PerDiemsService } from './per-diems.service.js';
export { PerDiemsService } from './per-diems.service.js';
@ApiTags('per-diems')
@ApiBearerAuth()
@AreaAccess('accounting')
@Controller('per-diems')
class PerDiemsController {
  constructor(
    @Inject(PerDiemsService) private readonly service: PerDiemsService,
    @Inject(PerDiemSuggestionService)
    private readonly suggestions: PerDiemSuggestionService,
  ) {}
  @Get() list(@CurrentUser() a: Actor, @Query() q: PerDiemQuery) {
    return this.service.list(a, q);
  }
  @Get('trips/:tripId') summary(
    @CurrentUser() a: Actor,
    @Param('tripId', ParseUUIDPipe) id: string,
  ) {
    return this.suggestions.summary(a, id);
  }
  @Post('trips/:tripId/generate') generate(
    @CurrentUser() a: Actor,
    @Param('tripId', ParseUUIDPipe) id: string,
    @Body() d: GeneratePerDiemDto,
  ) {
    return this.suggestions.generateForTrip(a, id, d);
  }
  @Post('approve') approveMany(
    @CurrentUser() a: Actor,
    @Body() d: BulkPerDiemDto,
  ) {
    return this.service.transition(a, d, PerDiemAction.APPROVE);
  }
  @Post('reject') rejectMany(
    @CurrentUser() a: Actor,
    @Body() d: BulkPerDiemDto,
  ) {
    return this.service.transition(a, d, PerDiemAction.REJECT);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(a, id);
  }
  @Post() create(@CurrentUser() a: Actor, @Body() d: CreatePerDiemDto) {
    return this.service.create(a, d);
  }
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdatePerDiemDto,
  ) {
    return this.service.update(a, id, d);
  }
  @Post(':id/approve') approve(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.transition(a, { ids: [id] }, PerDiemAction.APPROVE);
  }
  @Post(':id/reject') reject(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: RejectPerDiemDto,
  ) {
    return this.service.transition(
      a,
      { ...d, ids: [id] },
      PerDiemAction.REJECT,
    );
  }
  @Post(':id/revise') revise(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.transition(a, { ids: [id] }, PerDiemAction.REVISE);
  }
}
@ApiTags('per-diem-policy')
@ApiBearerAuth()
@AreaAccess('accounting')
@Controller()
class PerDiemPolicyController {
  constructor(
    @Inject(PerDiemPolicyService)
    private readonly service: PerDiemPolicyService,
  ) {}
  @Get('companies/current/per-diem-policy') company(@CurrentUser() a: Actor) {
    return this.service.getCompanyPolicy(a.companyId);
  }
  @Patch('companies/current/per-diem-policy') saveCompany(
    @CurrentUser() a: Actor,
    @Body() d: CompanyPerDiemPolicyDto,
  ) {
    return this.service.saveCompanyPolicy(a, d);
  }
  @Get('drivers/:id/per-diem-config') driver(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getDriverConfig(a.companyId, id);
  }
  @Patch('drivers/:id/per-diem-config') saveDriver(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: DriverPerDiemConfigDto,
  ) {
    return this.service.updateDriverConfig(a, id, d);
  }
  @Get('drivers/:id/effective-per-diem-policy') effective(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.resolveEffectivePolicy(a.companyId, id);
  }
}
@Module({
  controllers: [PerDiemsController, PerDiemPolicyController],
  providers: [PerDiemsService, PerDiemPolicyService, PerDiemSuggestionService],
  exports: [PerDiemsService, PerDiemPolicyService, PerDiemSuggestionService],
})
export class PerDiemsModule {}
