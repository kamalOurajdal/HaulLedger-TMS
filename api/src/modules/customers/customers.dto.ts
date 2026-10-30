import { PartialType } from '@nestjs/swagger';
import { CustomerStatus, CustomerType } from './customers.enums.js';
import {
  Choice,
  DecimalInput,
  Email,
  Integer,
  Text,
} from '../../common/dto/fields.js';
import { ListQuery } from '../../common/query/list-query.dto.js';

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
  @Choice(CustomerStatus) status?: CustomerStatus;
  @Text(false, 5000) notes?: string;
}
export class UpdateCustomerDto extends PartialType(CreateCustomerDto, {
  skipNullProperties: false,
}) {}
export class CustomerQuery extends ListQuery {
  @Choice(CustomerStatus) declare status?: CustomerStatus;
}
