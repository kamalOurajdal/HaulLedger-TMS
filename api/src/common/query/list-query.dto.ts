import { OmitType } from '@nestjs/swagger';
import { Id, Text } from '../dto/fields.js';
import { PageQuery } from '../dto/query.dto.js';
export class ListQuery extends OmitType(PageQuery, ['sortBy'] as const) {
  @Text(false, 64) sortBy = 'createdAt';
  @Text(false, 40) status?: string;
  @Text(false, 40) purpose?: string;
  @Text(false, 100) origin?: string;
  @Text(false, 100) destination?: string;
  @Text(false, 40) tab?: string;
  @Id() trailerId?: string;
  @Id() loadId?: string;
  @Id() categoryId?: string;
  @Id() invoiceId?: string;
  @Id() vendorId?: string;
  @Id() maintenanceRecordId?: string;
  @Text(false, 16000) filters?: string;
  @Text(false, 4000) columnFilters?: string;
}
