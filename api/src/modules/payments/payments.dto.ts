import { OmitType, PartialType } from '@nestjs/swagger';
import {
  Choice,
  DateInput,
  DecimalInput,
  Id,
  Text,
} from '../../common/dto/fields.js';
import { PaymentMethod } from './payments.enums.js';
export class CreatePaymentDto {
  @Id(true) invoiceId: string;
  @DateInput() paymentDate: Date;
  @DecimalInput() amount: string;
  @Choice(PaymentMethod) method?: PaymentMethod;
  @Text(false, 200) referenceNumber?: string;
}
export class InvoicePaymentDto extends OmitType(CreatePaymentDto, [
  'invoiceId',
] as const) {}
export class UpdatePaymentDto extends PartialType(
  OmitType(CreatePaymentDto, ['invoiceId', 'amount'] as const),
  { skipNullProperties: false },
) {}
