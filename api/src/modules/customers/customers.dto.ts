import { PartialType } from '@nestjs/swagger';
import {
  Text,
  Choice,
  Email,
  Integer,
  DecimalInput,
} from '../../common/dto/fields.js';
import { EntityStatus, CustomerType } from '../../generated/prisma/enums.js';
import { PageQuery } from '../../common/dto/query.dto.js';
export class CreateCustomerDto {
  @Text() name: string;
  @Choice(CustomerType) type?: CustomerType;
  @Text(false) mcNumber?: string;
  @Text(false) dotNumber?: string;
  @Text(false) contactName?: string;
  @Text(false) phone?: string;
  @Email() email?: string;
  @Email() billingEmail?: string;
  @Text(false) city?: string;
  @Text(false, 2) state?: string;
  @Text(false, 20) zip?: string;
  @Text(false) billingAddress?: string;
  @Integer(false, 0, 365) paymentTermsDays?: number;
  @DecimalInput(false) creditLimit?: string;
  @Choice(EntityStatus) status?: EntityStatus;
  @Text(false, 5000) notes?: string;
}
export class UpdateCustomerDto extends PartialType(CreateCustomerDto, {
  skipNullProperties: false,
}) {}
export class CustomerQuery extends PageQuery {
  @Choice(EntityStatus) status?: EntityStatus;
}
