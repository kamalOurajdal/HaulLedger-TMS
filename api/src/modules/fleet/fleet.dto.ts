import { Type } from 'class-transformer';
import { ValidateNested, IsOptional } from 'class-validator';
import { DriverPerDiemConfigDto } from '../per-diems/per-diem.dto.js';
import {
  IsArray,
  IsString,
  ArrayMaxSize,
  ValidateIf,
  MaxLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PartialType } from '@nestjs/swagger';
import {
  Text,
  Choice,
  Email,
  Integer,
  DecimalInput,
  DateInput,
  Id,
  Bool,
} from '../../common/dto/fields.js';
import {
  AssetStatus,
  EquipmentType,
  DriverStatus,
  EngagementType,
  PayMethod,
} from '../../generated/prisma/enums.js';
import { PageQuery } from '../../common/dto/query.dto.js';
export class CreateTruckDto {
  @Text(true, 40) unitNumber: string;
  @Text(false, 17) vin?: string;
  @Text(false, 30) plate?: string;
  @Integer(false, 1900, 2200) year?: number;
  @Text(false) make?: string;
  @Text(false) model?: string;
  @Choice(AssetStatus) status?: AssetStatus;
  @DecimalInput(false) odometer?: string;
  @DecimalInput(false, 3) averageMpg?: string;
  @Text(false, 2) state?: string;
  @DateInput(false) registrationExpiration?: Date;
  @DateInput(false) inspectionExpiration?: Date;
  @DateInput(false) insuranceExpiration?: Date;
  @Text(false) currentLocation?: string;
}
export class UpdateTruckDto extends PartialType(CreateTruckDto, {
  skipNullProperties: false,
}) {}
export class CreateTrailerDto {
  @Text(true, 40) unitNumber: string;
  @Choice(EquipmentType) type?: EquipmentType;
  @Text(false, 17) vin?: string;
  @Text(false, 30) plate?: string;
  @Integer(false, 1900, 2200) year?: number;
  @Text(false) make?: string;
  @Text(false) model?: string;
  @Choice(AssetStatus) status?: AssetStatus;
  @DateInput(false) registrationExpiration?: Date;
  @DateInput(false) inspectionExpiration?: Date;
}
export class UpdateTrailerDto extends PartialType(CreateTrailerDto, {
  skipNullProperties: false,
}) {}
export class CreateDriverDto {
  @ApiProperty({ required: false, type: DriverPerDiemConfigDto }) @IsOptional() @ValidateNested() @Type(() => DriverPerDiemConfigDto) perDiemConfig?: DriverPerDiemConfigDto;
  @Text(true, 100) firstName: string;
  @Text(true, 100) lastName: string;
  @Text(false, 40) phone?: string;
  @Email() email?: string;
  @Text(false, 40) employeeNumber?: string;
  @Choice(EngagementType) engagementType?: EngagementType;
  @Choice(DriverStatus) status?: DriverStatus;
  @DateInput(false) hireDate?: Date;
  @Text(false) homeLocation?: string;
  @Text(false, 5000) notes?: string;
  @ApiProperty({ required: false, type: [String] })
  @ValidateIf((_o: unknown, v: unknown) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  endorsements?: string[];
  @Text(false, 30) salaryPeriod?: string;
  @Text(false, 1000) customPayDescription?: string;
  @Text(false, 1000) payNotes?: string;
  @Text(false, 100) emergencyContactName?: string;
  @Text(false, 40) emergencyContactPhone?: string;
  @Text(false, 100) emergencyContactRelationship?: string;
  @Text(false, 50) cdlNumber?: string;
  @Text(false, 2) cdlState?: string;
  @Text(false, 10) cdlClass?: string;
  @DateInput(false) cdlExpiration?: Date;
  @DateInput(false) medicalCardExpiration?: Date;
  @Choice(PayMethod) defaultPayMethod?: PayMethod;
  @DecimalInput(false, 4) defaultPayRate?: string;
  @DecimalInput(false) defaultReimbursementPercent?: string;
  @DecimalInput(false) defaultDeductionPercent?: string;
  @Id() userId?: string;
}
export class UpdateDriverDto extends PartialType(CreateDriverDto, {
  skipNullProperties: false,
}) {}
export class AssetQuery extends PageQuery {
  @Choice(AssetStatus) status?: AssetStatus;
}
export class DriverQuery extends PageQuery {
  @Choice(DriverStatus) status?: DriverStatus;
}
