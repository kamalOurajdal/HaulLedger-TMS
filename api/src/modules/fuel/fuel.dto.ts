import { ValidateIf } from 'class-validator';
import { OmitType, PartialType } from '@nestjs/swagger';
import {
  Choice,
  DateInput,
  DecimalInput,
  Id,
  Jurisdiction,
  Text,
} from '../../common/dto/fields.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { AdjustmentType, PaidBy } from '../expenses/expenses.enums.js';
import { FuelType } from './fuel.enums.js';

export class CreateFuelDto {
  @Id() sourceInboxId?: string;
  @Id(true) truckId: string;
  @Id() driverId?: string;
  @ValidateIf((_o, v) => v != null)
  @Id()
  tripId?: string | null;
  @ValidateIf((_o, v) => v != null)
  @Id()
  loadId?: string | null;
  @Id() vendorId?: string;
  @DateInput() date: Date;
  @Text(false, 100) city?: string;
  @Jurisdiction(false) state?: string;
  @Choice(FuelType) fuelType?: FuelType;
  @DecimalInput(true, 3) gallons: string;
  @DecimalInput(true, 4) pricePerGallon: string;
  @DecimalInput(false) totalAmount?: string;
  @DecimalInput(false) odometer?: string;
  @Choice(PaidBy) paidBy?: PaidBy;
  @Choice(AdjustmentType) driverAdjustmentType?: AdjustmentType;
  @DecimalInput(false) driverAdjustmentPercent?: string;
}
export class UpdateFuelDto extends PartialType(
  OmitType(CreateFuelDto, ['sourceInboxId'] as const),
  {
    skipNullProperties: false,
  },
) {
  @DateInput(false) expectedUpdatedAt?: Date;
}
export class FuelQuery extends OmitType(ListQuery, ['loadId'] as const) {
  @Choice(FuelType) fuelType?: FuelType;
  @Jurisdiction(false) state?: string;
}
