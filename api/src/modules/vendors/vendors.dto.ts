import { PartialType } from '@nestjs/swagger';
import { VendorStatus, VendorType } from './vendors.enums.js';
import { Choice, Email, Text } from '../../common/dto/fields.js';
import { ListQuery } from '../../common/query/list-query.dto.js';

export class CreateVendorDto {
  @Text() name: string;
  @Choice(VendorType) type?: VendorType;
  @Text(false) phone?: string;
  @Email() email?: string;
  @Text(false) address?: string;
  @Choice(VendorStatus) status?: VendorStatus;
  @Text(false, 5000) notes?: string;
}
export class UpdateVendorDto extends PartialType(CreateVendorDto, {
  skipNullProperties: false,
}) {}
export class VendorQuery extends ListQuery {
  @Choice(VendorStatus) declare status?: VendorStatus;
}
