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
    return this.service.get(actor, id);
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
  @Delete(':id') deactivate(
    @CurrentUser() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.deactivate(actor, id);
  }
}
@Module({
  controllers: [VendorController],
  providers: [VendorService],
  exports: [VendorService],
})
export class VendorsModule {}
