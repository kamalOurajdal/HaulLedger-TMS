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
  CreateCustomerDto,
  UpdateCustomerDto,
  CustomerQuery,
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
    return this.service.get(actor, id);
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
  @Delete(':id') deactivate(
    @CurrentUser() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.deactivate(actor, id);
  }
}
@Module({
  controllers: [CustomerController],
  providers: [CustomerService],
  exports: [CustomerService],
})
export class CustomersModule {}
