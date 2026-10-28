import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';
import {
  Choice,
  DateInput,
  DecimalInput,
  Id,
  Text,
} from '../../common/dto/fields.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { InvoiceStatus } from './invoices.enums.js';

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
export class InvoiceQuery extends ListQuery {
  @Choice(InvoiceStatus) declare status?: InvoiceStatus;
}
