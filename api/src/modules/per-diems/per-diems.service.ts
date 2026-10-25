import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { AuditService } from '../../database/audit.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { pageArgs, paged, dateRange } from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
import { calculationSnapshot } from './per-diem-calculator.js';
import { requirePerDiemManager } from './per-diem-policy.service.js';
import { CreatePerDiemDto, UpdatePerDiemDto, PerDiemQuery, BulkPerDiemDto } from './per-diem.dto.js';
const include = { driver: { select: { id: true, firstName: true, lastName: true } }, trip: { select: { id: true, tripNumber: true } }, settlement: { select: { id: true, settlementNumber: true } } } satisfies Prisma.PerDiemEntryInclude;
@Injectable()
export class PerDiemsService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService, @Inject(AuditService) private readonly audit: AuditService) {}
  async list(a: Actor, q: PerDiemQuery) {
    const where: Prisma.PerDiemEntryWhereInput = { companyId: a.companyId, driverId: q.driverId, tripId: q.tripId, status: q.status, date: dateRange(q), ...(q.search ? { OR: [{ driver: { firstName: { contains: q.search, mode: 'insensitive' } } }, { driver: { lastName: { contains: q.search, mode: 'insensitive' } } }, { trip: { tripNumber: { contains: q.search, mode: 'insensitive' } } }] } : {}) };
    const [rows, total, groups] = await Promise.all([
      this.db.perDiemEntry.findMany({ where, ...pageArgs(q), include }), this.db.perDiemEntry.count({ where }),
      this.db.perDiemEntry.groupBy({ by: ['status'], where: { ...where, status: undefined }, _sum: { amount: true }, _count: true }),
    ]);
    return { ...paged(rows, total, q), summary: Object.fromEntries(groups.map((group) => [group.status, { count: group._count, amount: group._sum.amount ?? '0' }])) };
  }
  async get(a: Actor, id: string) { return found(await this.db.perDiemEntry.findFirst({ where: { companyId: a.companyId, id }, include }), 'Per diem'); }
  create(a: Actor, input: CreatePerDiemDto) {
    requirePerDiemManager(a);
    return this.db.transaction(async (tx) => {
      found(await tx.driver.findFirst({ where: { companyId: a.companyId, id: input.driverId } }), 'Driver');
      if (input.tripId) found(await tx.trip.findFirst({ where: { companyId: a.companyId, id: input.tripId, driverId: input.driverId } }), 'Driver trip');
      const { baseRate, percentage, ...rest } = input;
      const date = new Date(input.date.toISOString().slice(0, 10) + 'T00:00:00Z');
      const duplicate = await tx.perDiemEntry.findFirst({ where: { companyId: a.companyId, driverId: input.driverId, tripId: input.tripId ?? null, date } });
      invariant(!duplicate, 'DUPLICATE_PER_DIEM', 'A per diem already exists for this driver, trip, and date.', 409);
      const row = await tx.perDiemEntry.create({ data: { ...rest, date, ...calculationSnapshot(baseRate, percentage ?? '100'), companyId: a.companyId, dayType: 'MANUAL', policySource: 'MANUAL', status: 'SUGGESTED' } });
      await this.audit.write(tx, a, 'PerDiemEntry', row.id, 'MANUALLY_CREATED', { newValue: JSON.parse(JSON.stringify(row)) });
      return row;
    });
  }
  update(a: Actor, id: string, input: UpdatePerDiemDto) {
    requirePerDiemManager(a);
    return this.db.transaction(async (tx) => {
      const old = found(await tx.perDiemEntry.findFirst({ where: { companyId: a.companyId, id } }), 'Per diem');
      invariant(old.status === 'SUGGESTED' && !old.settlementId, 'PER_DIEM_LOCKED', 'Only suggested per diems can be edited. Return an approved entry to review first.');
      const row = await tx.perDiemEntry.update({ where: { companyId_id: { companyId: a.companyId, id } }, data: { ...calculationSnapshot(input.baseRate, input.percentage), notes: input.notes, dayType: 'MANUAL', policySource: 'MANUAL' } });
      await this.audit.write(tx, a, 'PerDiemEntry', id, 'SUGGESTION_EDITED', { oldValue: JSON.parse(JSON.stringify(old)), newValue: JSON.parse(JSON.stringify(row)) });
      return row;
    });
  }
  transition(a: Actor, input: BulkPerDiemDto, action: 'approve' | 'reject' | 'revise') {
    requirePerDiemManager(a);
    return this.db.transaction(async (tx) => {
      const rows = await tx.perDiemEntry.findMany({ where: { companyId: a.companyId, id: { in: input.ids } } });
      invariant(rows.length === input.ids.length && new Set(input.ids).size === input.ids.length, 'NOT_FOUND', 'One or more entries were not found.', 404);
      invariant(rows.every((row) => !row.settlementId && (action === 'revise' ? row.status === 'APPROVED' : action === 'reject' ? ['SUGGESTED', 'APPROVED'].includes(row.status) : row.status === 'SUGGESTED')), 'INVALID_STATE', 'Selected entries are reserved, settled, or no longer in the required state. Refresh and review them again.');
      const data = action === 'approve' ? { status: 'APPROVED' as const, approvedAt: new Date(), approvedByUserId: a.id, rejectedAt: null, rejectedByUserId: null, rejectionReason: null } : action === 'reject' ? { status: 'REJECTED' as const, rejectedAt: new Date(), rejectedByUserId: a.id, rejectionReason: input.reason ?? null } : { status: 'SUGGESTED' as const, approvedAt: null, approvedByUserId: null };
      await tx.perDiemEntry.updateMany({ where: { companyId: a.companyId, id: { in: input.ids } }, data });
      for (const row of rows) await this.audit.write(tx, a, 'PerDiemEntry', row.id, action.toUpperCase(), { oldValue: JSON.parse(JSON.stringify(row)), newValue: JSON.parse(JSON.stringify(data)) });
      return { count: rows.length };
    });
  }
}
