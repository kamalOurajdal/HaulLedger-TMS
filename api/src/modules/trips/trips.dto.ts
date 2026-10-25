import { PartialType, ApiProperty } from '@nestjs/swagger';
import {
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  IsUUID,
  ArrayUnique,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  Text,
  Id,
  Choice,
  DateInput,
  DecimalInput,
} from '../../common/dto/fields.js';
import {
  TripStatus,
  MileageSource,
  MovementType,
} from '../../generated/prisma/enums.js';
import { PageQuery } from '../../common/dto/query.dto.js';
export class CreateTripDto {
  @Id(true) truckId: string;
  @Id(true) driverId: string;
  @Id() trailerId?: string;
  @Text(true) startLocation: string;
  @Text(false) endLocation?: string;
  @DateInput(false) startDate?: Date;
  @DateInput(false) endDate?: Date;
  @DecimalInput(false) startOdometer?: string;
  @DecimalInput(false) endOdometer?: string;
  @Text(false, 5000) notes?: string;
}
export class UpdateTripDto extends PartialType(CreateTripDto, {
  skipNullProperties: false,
}) {
  @Choice(TripStatus) status?: TripStatus;
  @DateInput(false) actualStartDate?: Date;
  @DateInput(false) actualEndDate?: Date;
}
export class DispatchDto {
  @Id() tripId?: string;
  @ApiProperty({ required: false, type: CreateTripDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateTripDto)
  newTrip?: CreateTripDto;
}
export class AddTripLoadDto {
  @Id(true) loadId: string;
}
export class ReorderStopsDto {
  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  stopIds: string[];
}
export class UpdateSegmentDto {
  @DecimalInput(false) plannedMiles?: string;
  @DecimalInput(false) actualMiles?: string;
  @Choice(MileageSource) plannedMilesSource?: MileageSource;
  @Choice(MileageSource) actualMilesSource?: MileageSource;
  @Choice(MovementType) movementType?: MovementType;
}
export class TripQuery extends PageQuery {
  @Choice(TripStatus) status?: TripStatus;
}

const manualStopTypes = {
  FUEL: 'FUEL',
  BREAK: 'BREAK',
  OTHER: 'OTHER',
} as const;
export class CreateTripStopDto {
  @Choice(manualStopTypes, true) type: 'FUEL' | 'BREAK' | 'OTHER';
  @Text(true) location: string;
  @DateInput(false) plannedArrival?: Date;
  @DateInput(false) plannedDeparture?: Date;
}
export class UpdateTripStopDto {
  @DateInput(false) actualArrival?: Date;
  @DateInput(false) actualDeparture?: Date;
  @Text(false, 40) status?: string;
}

export class TripActualDatesDto {
  @DateInput() actualStartDate: Date;
  @DateInput() actualEndDate: Date;
}
