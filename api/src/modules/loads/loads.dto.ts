import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  ValidateNested,
} from 'class-validator';
import {
  Choice,
  DateInput,
  DecimalInput,
  Id,
  Jurisdiction,
  Text,
} from '../../common/dto/fields.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { EquipmentType } from '../fleet/fleet.enums.js';
import { LoadStatus, LoadStopType } from './loads.enums.js';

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
  @Id() sourceInboxId?: string;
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
export class UpdateLoadDto extends PartialType(
  OmitType(CreateLoadDto, ['sourceInboxId'] as const),
  {
    skipNullProperties: false,
  },
) {}
export class LoadQuery extends ListQuery {
  @Choice(LoadStatus) declare status?: LoadStatus;
}
