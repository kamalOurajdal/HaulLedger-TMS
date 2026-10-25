import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min, Max, IsIn } from 'class-validator';
import { Id, DateInput, Text } from './fields.js';
export class PageQuery {
  @ApiPropertyOptional({ default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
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
  sortBy: 'createdAt' | 'updatedAt' = 'createdAt';
  @Text(false, 100) search?: string;
  @Id() customerId?: string;
  @Id() driverId?: string;
  @Id() truckId?: string;
  @Id() tripId?: string;
  @DateInput(false) dateFrom?: Date;
  @DateInput(false) dateTo?: Date;
}
export function pageArgs(query: PageQuery) {
  return {
    skip: (query.page - 1) * query.pageSize,
    take: query.pageSize,
    orderBy: { [query.sortBy]: query.sortOrder },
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
