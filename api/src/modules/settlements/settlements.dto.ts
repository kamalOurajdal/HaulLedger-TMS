import { ApiProperty, PartialType, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
} from 'class-validator';
import {
  Id,
  DateInput,
  DecimalInput,
  Text,
  Choice,
} from '../../common/dto/fields.js';
import {
  SettlementLineType,
  SettlementStatus,
} from '../../generated/prisma/enums.js';
import { PageQuery } from '../../common/dto/query.dto.js';
export class SettlementLineDto {
  @Choice(SettlementLineType, true) type: SettlementLineType;
  @Id() loadId?: string;
  @Id() expenseAdjustmentId?: string;
  @Id() perDiemId?: string;
  @Text() description: string;
  @DecimalInput(false) amount?: string;
}
export class CreateSettlementDto {
  @Id(true) driverId: string;
  @DateInput() periodStart: Date;
  @DateInput() periodEnd: Date;
  @ApiProperty({ type: [SettlementLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => SettlementLineDto)
  lines: SettlementLineDto[];
}
export class UpdateSettlementDto extends PartialType(
  OmitType(CreateSettlementDto, ['driverId'] as const),
  { skipNullProperties: false },
) {}
export class PaySettlementDto {
  @DateInput() paidDate: Date;
}
export class SettlementQuery extends PageQuery {
  @Choice(SettlementStatus) status?: SettlementStatus;
}

export class SettlementPreviewQuery extends SettlementQuery {
  @DecimalInput(false) bonus?: string;
  @DecimalInput(false) advance?: string;
  @DecimalInput(false) otherEarnings?: string;
}
