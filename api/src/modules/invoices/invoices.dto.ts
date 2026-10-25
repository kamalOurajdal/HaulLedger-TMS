import { PartialType, ApiProperty } from '@nestjs/swagger';
import {
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
  IsOptional,
  Matches,
  IsString,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  Id,
  DateInput,
  DecimalInput,
  Text,
  Choice,
} from '../../common/dto/fields.js';
import { InvoiceStatus } from '../../generated/prisma/enums.js';
import { PageQuery } from '../../common/dto/query.dto.js';
export class InvoiceLineDto {
  @Id() loadId?: string;
  @Text() description: string;
  @DecimalInput(true, 3) quantity: string;
  @DecimalInput() rate: string;
}
export class CreateInvoiceDto {
  @Id(true) customerId: string;
  @DateInput() invoiceDate: Date;
  @DateInput() dueDate: Date;
  @ApiProperty({ required: false, type: String, example: '-25.00' })
  @IsOptional()
  @IsString()
  @Matches(/^-?(0|[1-9][0-9]{0,9})(\.[0-9]{1,2})?$/)
  adjustments?: string;
  @Text(false, 5000) notes?: string;
  @ApiProperty({ type: [InvoiceLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  lines: InvoiceLineDto[];
}
export class UpdateInvoiceDto extends PartialType(CreateInvoiceDto, {
  skipNullProperties: false,
}) {}
export class InvoiceQuery extends PageQuery {
  @Choice(InvoiceStatus) status?: InvoiceStatus;
}
