import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsOptional,
  ValidateNested,
  IsArray,
  ArrayUnique,
} from 'class-validator';
import {
  Choice,
  Bool,
  DateInput,
  DecimalInput,
  Id,
  Text,
} from '../../common/dto/fields.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { TripStatus, TripLoadOutcome } from './trips.enums.js';

export class CreateTripDto {
  @Id(true) truckId: string;
  @Id(true) driverId: string;
  @Id() trailerId?: string;
  @DateInput(false) startDate?: Date;
  @Text(false, 5000) notes?: string;
}
export class UpdateTripDto extends PartialType(CreateTripDto, {
  skipNullProperties: false,
}) {
  @Bool() removeTrailer?: boolean;
  @Choice(TripStatus) status?: TripStatus;
  @DateInput(false) actualStartDate?: Date;
  @DateInput(false) actualEndDate?: Date;
  @DecimalInput(false) startOdometer?: string;
  @DecimalInput(false) endOdometer?: string;
  @Text(false, 2000) correctionReason?: string;
  @DateInput(false) expectedUpdatedAt?: Date;
}
export class StartTripDto {
  @DateInput(false) startDate?: Date;
  @DecimalInput(false) startOdometer?: string;
}
export class TripLoadOutcomeDto {
  @Id(true) loadId: string;
  @Choice(TripLoadOutcome, true) outcome: TripLoadOutcome;
}
export class CompleteTripDto {
  @ApiProperty({ type: [TripLoadOutcomeDto] })
  @IsArray()
  @ArrayUnique((item: TripLoadOutcomeDto | null) => item?.loadId)
  @ValidateNested({ each: true })
  @Type(() => TripLoadOutcomeDto)
  loadOutcomes: TripLoadOutcomeDto[];
  @DateInput(false) expectedUpdatedAt?: Date;
  @DateInput() endDate: Date;
  @DecimalInput() endOdometer: string;
}
export class TripOdometersDto {
  @Text(false, 2000) correctionReason?: string;
  @DateInput(false) expectedUpdatedAt?: Date;
  @DecimalInput() startOdometer: string;
  @DecimalInput(false) endOdometer?: string;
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
export class TripQuery extends ListQuery {
  @Choice(TripStatus) declare status?: TripStatus;
}
// Keep the existing per-diem correction API while storing one pair of trip dates.
export class TripActualDatesDto {
  @Text(false, 2000) correctionReason?: string;
  @DateInput(false) expectedUpdatedAt?: Date;
  @DateInput() actualStartDate: Date;
  @DateInput() actualEndDate: Date;
}

export class CancelTripDto {
  @DateInput(false) endDate?: Date;
  @DecimalInput(false) endOdometer?: string;
}
