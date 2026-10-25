import { ApiProperty, PartialType, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, ArrayMaxSize, ValidateNested } from 'class-validator';
import {
  Id,
  DateInput,
  DecimalInput,
  Text,
  Choice,
} from '../../common/dto/fields.js';
import { PaymentMethod } from '../../generated/prisma/enums.js';
export class PaymentAllocationDto {
  @Id(true) invoiceId: string;
  @DecimalInput() amount: string;
}
export class CreatePaymentDto {
  @Id(true) customerId: string;
  @DateInput() paymentDate: Date;
  @DecimalInput() amount: string;
  @Choice(PaymentMethod) method?: PaymentMethod;
  @Text(false, 200) referenceNumber?: string;
  @ApiProperty({ type: [PaymentAllocationDto] })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PaymentAllocationDto)
  allocations: PaymentAllocationDto[];
}
export class InvoicePaymentDto extends OmitType(CreatePaymentDto, [
  'customerId',
  'allocations',
] as const) {}
export class UpdatePaymentDto extends PartialType(
  OmitType(CreatePaymentDto, ['customerId', 'allocations', 'amount'] as const),
  { skipNullProperties: false },
) {}
