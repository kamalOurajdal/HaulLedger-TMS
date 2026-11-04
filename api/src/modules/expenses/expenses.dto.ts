import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';
import {
  Bool,
  Choice,
  DateInput,
  DecimalInput,
  Id,
  Integer,
  Text,
} from '../../common/dto/fields.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { AdjustmentType, PaidBy } from './expenses.enums.js';

export class CreateExpenseDto {
  @Id() sourceInboxId?: string;
  @Id() maintenanceRecordId?: string;
  @Id(true) categoryId: string;
  @Id() vendorId?: string;
  @Id() truckId?: string;
  @Id() trailerId?: string;
  @Id() tripId?: string;
  @Id() driverId?: string;
  @DateInput() date: Date;
  @DecimalInput() amount: string;
  @Text(false, 5000) description?: string;
  @Choice(PaidBy) paidBy?: PaidBy;
  @Choice(AdjustmentType) driverAdjustmentType?: AdjustmentType;
  @DecimalInput(false) driverAdjustmentPercent?: string;
}
export class UpdateExpenseDto extends PartialType(
  OmitType(CreateExpenseDto, ['sourceInboxId'] as const),
  {
    skipNullProperties: false,
  },
) {}
export class ExpenseQuery extends OmitType(ListQuery, ['loadId'] as const) {
  @Id() declare categoryId?: string;
  @Id() maintenanceRecordId?: string;
  @Choice(PaidBy) paidBy?: PaidBy;
}
export class CreateCategoryDto {
  @Text(true, 100) name: string;
  @Id() parentId?: string;
  @Bool() active?: boolean;
  @Integer() sortOrder?: number;
}
export class UpdateCategoryDto extends PartialType(CreateCategoryDto, {
  skipNullProperties: false,
}) {}

export class ReorderCategoriesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  categoryIds: string[];
}
