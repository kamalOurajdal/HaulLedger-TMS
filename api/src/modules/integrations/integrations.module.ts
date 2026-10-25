import { Module } from '@nestjs/common';
import { DocumentProcessingService } from './document-processing.service.js';
@Module({
  providers: [DocumentProcessingService],
  exports: [DocumentProcessingService],
})
export class IntegrationsModule {}
