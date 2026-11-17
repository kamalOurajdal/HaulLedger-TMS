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
  Text,
} from '../../common/dto/fields.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { SettlementLineType, SettlementStatus } from './settlements.enums.js';

export class SettlementLineDto {
  @Id() earningId?: string;
  @Choice(SettlementLineType, true) type: SettlementLineType;
  @Id() loadId?: string;
  @Id() expenseAdjustmentId?: string;
  @Id() perDiemId?: string;
  @Text(false) description: string;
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
export class SettlementQuery extends ListQuery {
  @Choice(SettlementStatus) declare status?: SettlementStatus;
}

export class SettlementPreviewQuery extends SettlementQuery {
  @DecimalInput(false) bonus?: string;
  @DecimalInput(false) advance?: string;
  @DecimalInput(false) otherEarnings?: string;
}

export class RecordPeriodPayDto {
  @Id(true) driverId: string;
  @DateInput() workDate: Date;
  @DecimalInput(false, 4) approvedHours?: string;
}
export class CorrectEarningDto {
  @DecimalInput(true) amount: string;
  @Text(true, 1000) reason: string;
}
