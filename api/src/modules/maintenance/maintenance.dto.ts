import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  MaintenanceScheduleStatus,
  MaintenanceIntervalUnit,
} from './maintenance.enums.js';
import {
  Choice,
  Bool,
  DateInput,
  DecimalInput,
  Id,
  Integer,
  Text,
} from '../../common/dto/fields.js';
import { CreateExpenseDto } from '../expenses/expenses.dto.js';

export class MaintenanceExpenseDto extends OmitType(CreateExpenseDto, [
  'maintenanceRecordId',
  'truckId',
  'trailerId',
  'sourceInboxId',
] as const) {}
export class MaintenanceExpenseChangeDto extends PartialType(
  MaintenanceExpenseDto,
  { skipNullProperties: false },
) {
  @Id() id?: string;
}
export class CreateMaintenanceDto {
  @Bool() scheduleEnabled?: boolean;
  @Id() sourceInboxId?: string;
  @Id() scheduleId?: string;
  @Id() truckId?: string;
  @Id() trailerId?: string;
  @Id() vendorId?: string;
  @Text(true, 100) serviceType: string;
  @DateInput() serviceDate: Date;
  @DecimalInput(false) odometer?: string;
  @Text(false, 5000) description?: string;
  @DecimalInput(false) nextDueMiles?: string;
  @DateInput(false) nextDueDate?: Date;
  @ValidateIf((_o, value) => value != null)
  @Integer(false, 1)
  intervalMiles?: number | null;
  @ValidateIf((_o, value) => value != null)
  @Integer(false, 1, 3650)
  intervalValue?: number | null;
  @Choice(MaintenanceIntervalUnit) intervalUnit?: MaintenanceIntervalUnit;
  @ApiProperty({ type: [MaintenanceExpenseDto], required: false })
  @ValidateIf((_o, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => MaintenanceExpenseDto)
  expenses?: MaintenanceExpenseDto[];
}
export class UpdateMaintenanceDto extends PartialType(
  OmitType(CreateMaintenanceDto, [
    'sourceInboxId',
    'scheduleId',
    'expenses',
  ] as const),
  { skipNullProperties: false },
) {
  @ValidateIf((_o, value) => value != null) declare truckId?: string;
  @ValidateIf((_o, value) => value != null) declare trailerId?: string;
  @ValidateIf((_o, value) => value != null) declare vendorId?: string;
  @ValidateIf((_o, value) => value != null) declare odometer?: string;
  @ValidateIf((_o, value) => value != null) declare nextDueMiles?: string;
  @ValidateIf((_o, value) => value != null) declare nextDueDate?: Date;
  @ValidateIf((_o, value) => value != null) declare intervalMiles?:
    number | null;
  @ValidateIf((_o, value) => value != null) declare intervalValue?:
    number | null;
  // Omitted: preserve all charges. Provided: update/create these and delete omitted active charges.
  // An entry containing only id preserves an unchanged (possibly settled) charge.
  @ApiProperty({ type: [MaintenanceExpenseChangeDto], required: false })
  @ValidateIf((_o, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => MaintenanceExpenseChangeDto)
  expenses?: MaintenanceExpenseChangeDto[];
}
export class CreateScheduleDto {
  @Id() truckId?: string;
  @Id() trailerId?: string;
  @Text(true, 100) serviceType: string;
  @Integer(false, 1) intervalMiles?: number;
  @Integer(false, 1, 3650) intervalValue?: number;
  @Choice(MaintenanceIntervalUnit) intervalUnit?: MaintenanceIntervalUnit;
  @DecimalInput(false) nextDueMileage?: string;
  @DateInput(false) nextDueDate?: Date;
  @Choice(MaintenanceScheduleStatus) status?: MaintenanceScheduleStatus;
}
export class UpdateScheduleDto extends PartialType(CreateScheduleDto, {
  skipNullProperties: false,
}) {
  @ValidateIf((_o, value) => value != null) declare truckId?: string;
  @ValidateIf((_o, value) => value != null) declare trailerId?: string;
  @ValidateIf((_o, value) => value != null) declare nextDueMileage?: string;
  @ValidateIf((_o, value) => value != null) declare nextDueDate?: Date;
  @ValidateIf((_o, value) => value != null) declare intervalMiles?: number;
  @ValidateIf((_o, value) => value != null) declare intervalValue?: number;
}
