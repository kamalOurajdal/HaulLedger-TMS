import { PartialType } from '@nestjs/swagger';
import { EntityStatus } from '../../common/domain/entity-status.js';
import { Choice, Email, Text } from '../../common/dto/fields.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { VendorType } from './vendors.enums.js';

export class CreateVendorDto {
  @Text() name: string;
  @Choice(VendorType) type?: VendorType;
  @Text(false) phone?: string;
  @Email() email?: string;
  @Text(false) address?: string;
  @Choice(EntityStatus) status?: EntityStatus;
  @Text(false, 5000) notes?: string;
}
export class UpdateVendorDto extends PartialType(CreateVendorDto, {
  skipNullProperties: false,
}) {}
export class VendorQuery extends ListQuery {
  @Choice(EntityStatus) declare status?: EntityStatus;
}
