import { PartialType } from '@nestjs/swagger';
import { Text, Choice, Email } from '../../common/dto/fields.js';
import { EntityStatus, VendorType } from '../../generated/prisma/enums.js';
import { PageQuery } from '../../common/dto/query.dto.js';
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
export class VendorQuery extends PageQuery {
  @Choice(EntityStatus) status?: EntityStatus;
}
