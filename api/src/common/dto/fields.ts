import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsString,
  MaxLength,
  MinLength,
  IsUUID,
  ValidateIf,
  Matches,
  IsDate,
  IsEnum,
  IsBoolean,
  IsInt,
  Min,
  Max,
  IsEmail,
  isISO8601,
} from 'class-validator';
export const Text = (required = true, max = 500) =>
  applyDecorators(
    ApiProperty({ required, maxLength: max }),
    ...(required
      ? [MinLength(1)]
      : [
          ValidateIf((_object: unknown, value: unknown) => value !== undefined),
        ]),
    IsString(),
    MaxLength(max),
  );
export const Id = (required = false) =>
  applyDecorators(
    ApiProperty({ required, format: 'uuid' }),
    ...(required
      ? []
      : [
          ValidateIf((_object: unknown, value: unknown) => value !== undefined),
        ]),
    IsUUID(),
  );
export const DecimalInput = (required = true, decimals = 2) =>
  applyDecorators(
    ApiProperty({
      type: String,
      required,
      example: decimals === 2 ? '125.50' : '0.6500',
      description:
        'Nonnegative decimal string; monetary responses are also strings.',
    }),
    ...(required
      ? []
      : [
          ValidateIf((_object: unknown, value: unknown) => value !== undefined),
        ]),
    IsString(),
    Matches(new RegExp(`^(0|[1-9][0-9]{0,9})(\\.[0-9]{1,${decimals}})?$`)),
  );
export const DateInput = (required = true) =>
  applyDecorators(
    ApiProperty({ required, type: String, format: 'date-time' }),
    ...(required
      ? []
      : [
          ValidateIf((_object: unknown, value: unknown) => value !== undefined),
        ]),
    Transform(({ value }: { value: unknown }) =>
      value === null || value === undefined
        ? value
        : typeof value === 'string' &&
            isISO8601(value, { strict: true, strictSeparator: true })
          ? new Date(value)
          : value,
    ),
    IsDate(),
  );
export const Choice = (values: object, required = false) =>
  applyDecorators(
    ApiProperty({ required, enum: values }),
    ...(required
      ? []
      : [
          ValidateIf((_object: unknown, value: unknown) => value !== undefined),
        ]),
    IsEnum(values),
  );
export const Bool = () =>
  applyDecorators(
    ApiProperty({ required: false }),
    ValidateIf((_object: unknown, value: unknown) => value !== undefined),
    IsBoolean(),
  );
export const Integer = (required = false, min = 0, max = 1000000) =>
  applyDecorators(
    ApiProperty({ required }),
    ...(required
      ? []
      : [
          ValidateIf((_object: unknown, value: unknown) => value !== undefined),
        ]),
    IsInt(),
    Min(min),
    Max(max),
  );
export const Email = (required = false) =>
  applyDecorators(
    ApiProperty({ required }),
    ...(required
      ? []
      : [
          ValidateIf((_object: unknown, value: unknown) => value !== undefined),
        ]),
    IsEmail(),
    MaxLength(254),
  );

export const Jurisdiction = (required = true) =>
  applyDecorators(Text(required, 2), Matches(/^[A-Za-z]{2}$/));
