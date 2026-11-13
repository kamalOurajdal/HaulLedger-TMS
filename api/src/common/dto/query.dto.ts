import { BadRequestException } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min, Max, IsIn } from 'class-validator';
import { Id, DateInput, Text } from './fields.js';
export class PageQuery {
  @ApiPropertyOptional({ default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  page = 1;
  @ApiPropertyOptional({ default: 10, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 10;
  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder: 'asc' | 'desc' = 'desc';
  @ApiPropertyOptional({ enum: ['createdAt', 'updatedAt'] })
  @IsOptional()
  @IsIn(['createdAt', 'updatedAt'])
  sortBy: string = 'createdAt';
  @Text(false, 100) search?: string;
  @Id() customerId?: string;
  @Id() driverId?: string;
  @Id() truckId?: string;
  @Id() tripId?: string;
  @DateInput(false) dateFrom?: Date;
  @DateInput(false) dateTo?: Date;
}
export function pageArgs(query: PageQuery) {
  const skip = (query.page - 1) * query.pageSize;
  if (
    !Number.isInteger(query.page) ||
    query.page < 1 ||
    !Number.isInteger(query.pageSize) ||
    query.pageSize < 1 ||
    query.pageSize > 100 ||
    !Number.isSafeInteger(skip) ||
    skip > 2147483647
  )
    throw new BadRequestException(
      'Invalid pagination: pageSize must be 1–100 and offset at most 2147483647.',
    );
  return {
    skip,
    take: query.pageSize,
  };
}
export function paged<T>(data: T[], total: number, query: PageQuery) {
  return {
    data,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.ceil(total / query.pageSize),
    },
  };
}
export function dateRange(query: PageQuery) {
  return query.dateFrom || query.dateTo
    ? { gte: query.dateFrom, lte: query.dateTo }
    : undefined;
}
