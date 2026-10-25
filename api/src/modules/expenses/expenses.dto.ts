import { PartialType, ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  ArrayMaxSize,
  ArrayUnique,
  IsUUID,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import {
  Text,
  Id,
  Choice,
  DateInput,
  DecimalInput,
  Bool,
  Integer,
} from '../../common/dto/fields.js';
import {
  PaidBy,
  AllocationMethod,
  AdjustmentType,
} from '../../generated/prisma/enums.js';
import { PageQuery } from '../../common/dto/query.dto.js';
export class CreateExpenseDto {
  @Id(true) categoryId: string;
  @Id() vendorId?: string;
  @Id() truckId?: string;
  @Id() trailerId?: string;
  @Id() tripId?: string;
  @Id() loadId?: string;
  @Id() driverId?: string;
  @DateInput() date: Date;
  @DecimalInput() amount: string;
  @Text(false, 5000) description?: string;
  @Choice(PaidBy) paidBy?: PaidBy;
  @Choice(AllocationMethod) allocationMethod?: AllocationMethod;
  @Choice(AdjustmentType) driverAdjustmentType?: AdjustmentType;
  @DecimalInput(false) driverAdjustmentPercent?: string;
}
export class UpdateExpenseDto extends PartialType(CreateExpenseDto, {
  skipNullProperties: false,
}) {}
export class ManualAllocationDto {
  @Id(true) loadId: string;
  @DecimalInput() amount: string;
}
export class AllocateExpenseDto {
  @Choice(AllocationMethod, true) method: AllocationMethod;
  @ApiProperty({ required: false, type: [ManualAllocationDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ManualAllocationDto)
  allocations?: ManualAllocationDto[];
}
export class ExpenseQuery extends PageQuery {
  @Id() categoryId?: string;
  @Id() loadId?: string;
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
