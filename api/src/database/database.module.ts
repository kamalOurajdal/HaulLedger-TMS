import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';
import { SequenceService } from './sequence.service.js';
import { AuditService } from './audit.service.js';
@Global()
@Module({
  providers: [PrismaService, SequenceService, AuditService],
  exports: [PrismaService, SequenceService, AuditService],
})
export class DatabaseModule {}
