import { PartialType } from '@nestjs/swagger';
import {
  Id,
  DateInput,
  DecimalInput,
  Text,
  Choice,
  Jurisdiction,
} from '../../common/dto/fields.js';
import {
  FuelType,
  PaidBy,
  AdjustmentType,
} from '../../generated/prisma/enums.js';
import { PageQuery } from '../../common/dto/query.dto.js';
export class CreateFuelDto {
  @Id(true) truckId: string;
  @Id() driverId?: string;
  @Id() tripId?: string;
  @Id() loadId?: string;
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
export class UpdateFuelDto extends PartialType(CreateFuelDto, {
  skipNullProperties: false,
}) {}
export class FuelQuery extends PageQuery {
  @Choice(FuelType) fuelType?: FuelType;
  @Jurisdiction(false) state?: string;
}
