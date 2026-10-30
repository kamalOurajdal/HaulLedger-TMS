import { OmitType, PartialType, PickType } from '@nestjs/swagger';
import { MaintenanceScheduleStatus } from './maintenance.enums.js';
import {
  Bool,
  Choice,
  DateInput,
  DecimalInput,
  Id,
  Integer,
  Text,
} from '../../common/dto/fields.js';
import { CreateExpenseDto } from '../expenses/expenses.dto.js';
export class CreateMaintenanceDto extends PickType(CreateExpenseDto, [
  'paidBy',
  'driverId',
  'tripId',
  'driverAdjustmentType',
  'driverAdjustmentPercent',
] as const) {
  @Id() sourceInboxId?: string;
  @Id() truckId?: string;
  @Id() trailerId?: string;
  @Id() vendorId?: string;
  @Text(true, 100) serviceType: string;
  @DateInput() serviceDate: Date;
  @DecimalInput() cost: string;
  @DecimalInput(false) odometer?: string;
  @Text(false, 5000) description?: string;
  @DecimalInput(false) nextDueMiles?: string;
  @DateInput(false) nextDueDate?: Date;
  @Bool() partsOnly?: boolean;
}
export class UpdateMaintenanceDto extends PartialType(
  OmitType(CreateMaintenanceDto, ['partsOnly', 'sourceInboxId'] as const),
  { skipNullProperties: false },
) {}
export class CreateScheduleDto {
  @Id() truckId?: string;
  @Id() trailerId?: string;
  @Text(true, 100) serviceType: string;
  @Integer(false, 1) intervalMiles?: number;
  @Integer(false, 1, 3650) intervalDays?: number;
  @DecimalInput(false) nextDueMileage?: string;
  @DateInput(false) nextDueDate?: Date;
  @Choice(MaintenanceScheduleStatus) status?: MaintenanceScheduleStatus;
}
export class UpdateScheduleDto extends PartialType(CreateScheduleDto, {
  skipNullProperties: false,
}) {}
