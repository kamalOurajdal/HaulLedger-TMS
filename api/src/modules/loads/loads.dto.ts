import { PartialType, ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayMaxSize,
  IsArray,
  ValidateNested,
} from 'class-validator';
import {
  Text,
  Choice,
  Id,
  DecimalInput,
  DateInput,
  Jurisdiction,
} from '../../common/dto/fields.js';
import {
  EquipmentType,
  LoadStatus,
  LoadStopType,
} from '../../generated/prisma/enums.js';
import { PageQuery } from '../../common/dto/query.dto.js';
export class LoadStopDto {
  @Choice(LoadStopType, true) type: LoadStopType;
  @Text(false) facilityName?: string;
  @Text(false) address?: string;
  @Text(true, 100) city: string;
  @Jurisdiction() state: string;
  @Text(false, 20) zip?: string;
  @DateInput(false) appointmentStart?: Date;
  @DateInput(false) appointmentEnd?: Date;
  @Text(false) contactName?: string;
  @Text(false, 40) contactPhone?: string;
  @Text(false) referenceNumber?: string;
  @Text(false, 5000) notes?: string;
}
export class CreateLoadDto {
  @Id(true) customerId: string;
  @Text(false) customerLoadNumber?: string;
  @Text(false) poNumber?: string;
  @DecimalInput() rate: string;
  @Text(false) commodity?: string;
  @DecimalInput(false) weightLb?: string;
  @Choice(EquipmentType) equipmentRequired?: EquipmentType;
  @DecimalInput(false) estimatedRouteMiles?: string;
  @Choice(LoadStatus) status?: LoadStatus;
  @Text(false, 5000) notes?: string;
  @ApiProperty({ type: [LoadStopDto] })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => LoadStopDto)
  stops: LoadStopDto[];
}
export class UpdateLoadDto extends PartialType(CreateLoadDto, {
  skipNullProperties: false,
}) {}
export class LoadQuery extends PageQuery {
  @Choice(LoadStatus) status?: LoadStatus;
}
