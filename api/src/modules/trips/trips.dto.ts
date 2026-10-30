import { LifecycleReasonDto } from '../../common/dto/lifecycle.dto.js';
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsOptional, ValidateNested } from 'class-validator';
import {
  Choice,
  DateInput,
  DecimalInput,
  Id,
  Text,
} from '../../common/dto/fields.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { TripStatus } from './trips.enums.js';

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
  @Choice(TripStatus) status?: TripStatus;
}
export class StartTripDto {
  @DateInput(false) startDate?: Date;
  @DecimalInput(false) startOdometer?: string;
}
export class CompleteTripDto {
  @DateInput() endDate: Date;
  @DecimalInput() endOdometer: string;
}
export class TripOdometersDto {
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
  @DateInput() actualStartDate: Date;
  @DateInput() actualEndDate: Date;
}

export class CancelTripDto extends LifecycleReasonDto {
  @DateInput(false) endDate?: Date;
  @DecimalInput(false) endOdometer?: string;
}
