import { Injectable } from '@nestjs/common';
import type { Transaction } from './prisma.service.js';
import type { Actor } from '../modules/auth/actor.js';
import type { Prisma } from '../generated/prisma/client.js';
@Injectable()
export class AuditService {
  write(
    tx: Transaction,
    actor: Actor,
    entityType: string,
    entityId: string,
    action: string,
    values?: {
      oldValue?: Prisma.InputJsonObject;
      newValue?: Prisma.InputJsonObject;
    },
  ) {
    return tx.auditLog.create({
      data: {
        companyId: actor.companyId,
        userId: actor.id,
        entityType,
        entityId,
        action,
        ...values,
      },
    });
  }
}
