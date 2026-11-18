import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsOptional,
  ValidateNested,
  IsArray,
  ArrayUnique,
  IsUUID,
  ArrayMaxSize,
  ValidateIf,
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

const executing = (o: CreateTripDto) =>
  o.status === TripStatus.IN_PROGRESS || o.status === TripStatus.COMPLETED;

export class CreateTripDto {
  @ValidateIf((_o, v) => v != null)
  @Id()
  truckId?: string | null;
  @ValidateIf((_o, v) => v != null)
  @Id()
  driverId?: string | null;
  @Id() trailerId?: string;
  @Choice(TripStatus) status?: TripStatus;
  @ValidateIf((o: CreateTripDto, v: unknown) => v !== undefined || executing(o))
  @DateInput()
  startDate?: Date;
  @ValidateIf(
    (o: CreateTripDto, v: unknown) =>
      v !== undefined || o.status === TripStatus.COMPLETED,
  )
  @DateInput()
  endDate?: Date;
  @ValidateIf((o: CreateTripDto, v: unknown) => v !== undefined || executing(o))
  @DecimalInput()
  startOdometer?: string;
  @ValidateIf(
    (o: CreateTripDto, v: unknown) =>
      v !== undefined || o.status === TripStatus.COMPLETED,
  )
  @DecimalInput()
  endOdometer?: string;
  @ValidateIf((_o: unknown, v: unknown) => v != null)
  @DecimalInput(false)
  deadheadMiles?: string | null;
  @Text(false, 5000) notes?: string;
  @ValidateIf((_o: unknown, v: unknown) => v !== undefined)
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(100)
  @IsUUID(undefined, { each: true })
  loadIds?: string[];
  @Bool() confirmDelivered?: boolean;
}
export class UpdateTripDto {
  @ValidateIf((_o, v) => v != null)
  @Id()
  truckId?: string | null;
  @ValidateIf((_o, v) => v != null)
  @Id()
  driverId?: string | null;
  @Id() trailerId?: string;
  @Bool() removeTrailer?: boolean;
  @Choice(TripStatus) status?: TripStatus;
  @ValidateIf((_o: unknown, v: unknown) => v !== null)
  @DateInput(false)
  startDate?: Date | null;
  @ValidateIf((_o: unknown, v: unknown) => v !== null)
  @DateInput(false)
  endDate?: Date | null;
  @DecimalInput(false) startOdometer?: string;
  @DecimalInput(false) endOdometer?: string;
  @ValidateIf((_o: unknown, v: unknown) => v != null)
  @DecimalInput(false)
  deadheadMiles?: string | null;
  @Text(false, 5000) notes?: string;
  @ValidateIf((_o: unknown, v: unknown) => v !== undefined)
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(100)
  @IsUUID(undefined, { each: true })
  loadIds?: string[];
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
  @ValidateIf((_o: unknown, v: unknown) => v != null)
  @DecimalInput(false)
  deadheadMiles?: string | null;
}
export class TripOdometersDto {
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
  @DateInput(false) expectedUpdatedAt?: Date;
  @DateInput() actualStartDate: Date;
  @DateInput() actualEndDate: Date;
}

export class CancelTripDto {
  @DateInput(false) endDate?: Date;
  @DecimalInput(false) endOdometer?: string;
}
