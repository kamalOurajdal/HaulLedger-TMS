import { OmitType, PartialType } from '@nestjs/swagger';
import { Choice, Id, Integer, Text } from '../../common/dto/fields.js';
import { DocumentStatus, DocumentType } from './documents.enums.js';

export class CreateDocumentDto {
  @Choice(DocumentType, true) type: DocumentType;
  @Text(true, 255) fileName: string;
  @Text(true, 1000) storageKey: string;
  @Text(false, 100) mimeType?: string;
  @Integer(false, 0, 104857600) size?: number;
  @Id() loadId?: string;
  @Id() tripId?: string;
  @Id() expenseId?: string;
}
export class UpdateDocumentDto extends PartialType(
  OmitType(CreateDocumentDto, ['storageKey', 'size', 'mimeType'] as const),
  { skipNullProperties: false },
) {
  @Choice(DocumentStatus) status?: DocumentStatus;
}
