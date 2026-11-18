import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNumber,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  Choice,
  DateInput,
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
  @Id()
  sourceInboxId?: string;

  @Id(true)
  customerId: string;

  @Text(false)
  customerLoadNumber?: string;

  @Text(false)
  poNumber?: string;

  @ApiProperty({ type: Number, example: 1250.5 })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Rate must have at most 2 decimal places' },
  )
  @Min(0.01)
  @Max(9999999999.99)
  rate: number;

  @Text(false)
  commodity?: string;

  @ApiPropertyOptional({ type: Number, example: 45000.5 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9999999999.99)
  weightLb?: number;

  @Choice(EquipmentType)
  equipmentRequired?: EquipmentType;

  @ApiPropertyOptional({ type: Number, example: 1200.75 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9999999999.99)
  estimatedRouteMiles?: number;

  @Choice(LoadStatus)
  status?: LoadStatus;

  @DateInput(false) deliveredAt?: Date;

  @Text(false, 5000)
  notes?: string;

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
) {
  @DateInput(false) expectedUpdatedAt?: Date;
}
export class LoadQuery extends ListQuery {
  @Choice(LoadStatus) declare status?: LoadStatus;
}
