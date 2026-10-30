import { VendorStatus } from './vendors.enums.js';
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
import {
  CreateVendorDto,
  UpdateVendorDto,
  VendorQuery,
} from './vendors.dto.js';
import { VendorService } from './vendors.service.js';
@ApiTags('vendors')
@ApiBearerAuth()
@AreaAccess('accounting')
@Controller('vendors')
export class VendorController {
  constructor(@Inject(VendorService) private readonly service: VendorService) {}
  @Get() list(@CurrentUser() actor: Actor, @Query() query: VendorQuery) {
    return this.service.list(actor, query);
  }
  @Get(':id') get(
    @CurrentUser() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(actor, id);
  }
  @Post() create(@CurrentUser() actor: Actor, @Body() input: CreateVendorDto) {
    return this.service.create(actor, input);
  }
  @Patch(':id') update(
    @CurrentUser() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateVendorDto,
  ) {
    return this.service.update(actor, id, input);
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
    return this.service.update(a, id, { status: VendorStatus.ACTIVE });
  }
  @Post(':id/deactivate') deactivate(
    @CurrentUser() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.deactivate(actor, id);
  }
}
@Module({
  imports: [],
  controllers: [VendorController],
  providers: [VendorService],
  exports: [VendorService],
})
export class VendorsModule {}
