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
  CreateInvoiceDto,
  UpdateInvoiceDto,
  InvoiceQuery,
} from './invoices.dto.js';
import { InvoicePaymentDto } from '../payments/payments.dto.js';
import { PaymentsService } from '../payments/payments.service.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { InvoicesService } from './invoices.service.js';
@ApiTags('invoices')
@ApiBearerAuth()
@AreaAccess('accounting')
@Controller('invoices')
export class InvoicesController {
  constructor(
    @Inject(InvoicesService) private readonly service: InvoicesService,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
  ) {}
  @Get('') list(@CurrentUser() a: Actor, @Query() q: InvoiceQuery) {
    return this.service.list(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(a, id);
  }
  @Post('') create(@CurrentUser() a: Actor, @Body() d: CreateInvoiceDto) {
    return this.service.create(a, d);
  }
  @Patch(':id') update(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateInvoiceDto,
  ) {
    return this.service.update(a, id, d);
  }
  @Post(':id/send') send(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.send(a, id);
  }
  @Post(':id/void') voidInvoice(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.void(a, id);
  }
  @Post(':id/payments') payment(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: InvoicePaymentDto,
  ) {
    return this.payments.forInvoice(a, id, d);
  }
  @Delete(':id') archive(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.void(a, id, true);
  }
}
@Module({
  imports: [PaymentsModule],
  controllers: [InvoicesController],
  providers: [InvoicesService],
  exports: [InvoicesService],
})
export class InvoicesModule {}
