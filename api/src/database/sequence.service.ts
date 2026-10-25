import { Injectable } from '@nestjs/common';
import type { Transaction } from './prisma.service.js';
const prefixes = {
  load: 'HL',
  trip: 'T',
  invoice: 'INV',
  settlement: 'SET',
} as const;
@Injectable()
export class SequenceService {
  async next(tx: Transaction, companyId: string, key: keyof typeof prefixes) {
    const counter = await tx.companySequence.upsert({
      where: { companyId_key: { companyId, key } },
      create: { companyId, key, value: 1001 },
      update: { value: { increment: 1 } },
    });
    return `${prefixes[key]}-${counter.value}`;
  }
}
