import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsUUID,
  ValidateIf,
} from 'class-validator';
import {
  Bool,
  Choice,
  DateInput,
  DecimalInput,
  Id,
  Text,
} from '../../common/dto/fields.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { PerDiemPolicyMode, PerDiemStatus } from './per-diems.enums.js';

export class CompanyPerDiemPolicyDto {
  @ApiProperty() @IsBoolean() enabled: boolean;
  @DecimalInput() defaultDailyRate: string;
  @DecimalInput() departureDayPercent: string;
  @DecimalInput() fullDayPercent: string;
  @DecimalInput() returnDayPercent: string;
  @ApiProperty() @IsBoolean() requireOvernightTravel: boolean;
  @ApiProperty() @IsBoolean() autoSuggestOnTripCompletion: boolean;
}
export class DriverPerDiemConfigDto {
  @ApiProperty() @IsBoolean() enabled: boolean;
  @Choice(PerDiemPolicyMode, true) policyMode: PerDiemPolicyMode;
  @ValidateIf((_o, v) => v != null)
  @DecimalInput(false)
  customDailyRate?: string;
  @ValidateIf((_o, v) => v != null)
  @DecimalInput(false)
  customDepartureDayPercent?: string;
  @ValidateIf((_o, v) => v != null)
  @DecimalInput(false)
  customFullDayPercent?: string;
  @ValidateIf((_o, v) => v != null)
  @DecimalInput(false)
  customReturnDayPercent?: string;
}
export class CreatePerDiemDto {
  @Id(true) driverId: string;
  @Id() tripId?: string;
  @DateInput() date: Date;
  @DecimalInput() baseRate: string;
  @DecimalInput(false) percentage?: string;
  @Text(false, 2000) notes?: string;
}
// Driver, trip and date are immutable identities; editing a suggestion changes its snapshot only.
export class UpdatePerDiemDto {
  @DecimalInput() baseRate: string;
  @DecimalInput() percentage: string;
  @Text(false, 2000) notes?: string;
}
export class PerDiemQuery extends ListQuery {
  @Choice(PerDiemStatus) declare status?: PerDiemStatus;
}
export class RejectPerDiemDto {
  @Text(false, 2000) reason?: string;
}
export class BulkPerDiemDto extends RejectPerDiemDto {
  @ApiProperty({ type: [String], maxItems: 200 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  ids: string[];
}
export class GeneratePerDiemDto {
  @Bool() regenerate?: boolean;
  @Bool() includeRejected?: boolean;
}
