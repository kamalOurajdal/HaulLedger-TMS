import { CustomerStatus } from './customers.enums.js';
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
  CreateCustomerDto,
  CustomerQuery,
  UpdateCustomerDto,
} from './customers.dto.js';
import { CustomerService } from './customers.service.js';
@ApiTags('customers')
@ApiBearerAuth()
@AreaAccess('accounting')
@Controller('customers')
export class CustomerController {
  constructor(
    @Inject(CustomerService) private readonly service: CustomerService,
  ) {}
  @Get() list(@CurrentUser() actor: Actor, @Query() query: CustomerQuery) {
    return this.service.list(actor, query);
  }
  @Get(':id') get(
    @CurrentUser() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(actor, id);
  }
  @Post() create(
    @CurrentUser() actor: Actor,
    @Body() input: CreateCustomerDto,
  ) {
    return this.service.create(actor, input);
  }
  @Patch(':id') update(
    @CurrentUser() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateCustomerDto,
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
    return this.service.update(a, id, { status: CustomerStatus.ACTIVE });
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
  controllers: [CustomerController],
  providers: [CustomerService],
  exports: [CustomerService],
})
export class CustomersModule {}
