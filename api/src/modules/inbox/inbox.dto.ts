import { Bool, Choice, Id, Text } from '../../common/dto/fields.js';
import { InboxSource, InboxStatus } from './inbox.enums.js';

export class CreateInboxDto {
  @Choice(InboxSource, true) source: InboxSource;
  @Text(false, 50000) rawText?: string;
  @Id() documentId?: string;
}
export class UpdateInboxDto {
  @Choice(InboxStatus, true) status: InboxStatus;
}
export class ConfirmExtractionDto {
  @Text(true, 5000) value: string;
  @Bool() confirmed?: boolean;
}
