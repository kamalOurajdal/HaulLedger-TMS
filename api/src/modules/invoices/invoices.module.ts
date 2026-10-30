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
import { InvoicePaymentDto } from '../payments/payments.dto.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { PaymentsService } from '../payments/payments.service.js';
import {
  CreateInvoiceDto,
  InvoiceQuery,
  UpdateInvoiceDto,
} from './invoices.dto.js';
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
  @Get('stats') stats(@CurrentUser() a: Actor, @Query() q: InvoiceQuery) {
    return this.service.stats(a, q);
  }
  @Get(':id') get(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, id);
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
    @Body() d: LifecycleReasonDto,
  ) {
    return this.service.void(a, id, d.reason);
  }
  @Post(':id/payments') payment(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: InvoicePaymentDto,
  ) {
    return this.payments.forInvoice(a, id, d);
  }
  @Delete(':id') remove(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(a, id);
  }
}
@Module({
  imports: [PaymentsModule],
  controllers: [InvoicesController],
  providers: [InvoicesService],
  exports: [InvoicesService],
})
export class InvoicesModule {}
