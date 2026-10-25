import { Inject, Injectable } from '@nestjs/common';
import { PrismaService, type Transaction } from '../../database/prisma.service.js';
import { AuditService } from '../../database/audit.service.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { sum } from '../../common/domain/money.js';
import type { Actor } from '../auth/actor.js';
import { calculatePerDiems } from './per-diem-calculator.js';
import { PerDiemPolicyService, requirePerDiemManager } from './per-diem-policy.service.js';
import type { GeneratePerDiemDto } from './per-diem.dto.js';

@Injectable()
export class PerDiemSuggestionService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService, @Inject(PerDiemPolicyService) private readonly policies: PerDiemPolicyService, @Inject(AuditService) private readonly audit: AuditService) {}
  generateForTrip(a: Actor, tripId: string, options: GeneratePerDiemDto = {}) {
    requirePerDiemManager(a);
    return this.db.transaction((tx) => this.generateInTransaction(tx, a, tripId, options));
  }
  async generateInTransaction(tx: Transaction, a: Actor, tripId: string, options: GeneratePerDiemDto & { automatic?: boolean } = {}) {
    const trip = found(await tx.trip.findFirst({ where: { companyId: a.companyId, id: tripId } }), 'Trip');
    const policy = await this.policies.resolveEffectivePolicy(a.companyId, trip.driverId, tx);
    if (options.regenerate) await this.clearSuggestions(tx, a, tripId, options.includeRejected);
    if (trip.status !== 'COMPLETED') return { created: 0, reason: 'TRIP_NOT_COMPLETED' };
    if (options.automatic && !policy.autoSuggestOnTripCompletion) return { created: 0, reason: 'AUTO_SUGGEST_DISABLED' };
    const calculated = calculatePerDiems(policy, trip.actualStartDate, trip.actualEndDate);
    const existing = await tx.perDiemEntry.findMany({ where: { companyId: a.companyId, tripId, driverId: trip.driverId }, select: { date: true } });
    const dates = new Set(existing.map((entry) => entry.date.toISOString().slice(0, 10)));
    const entries = calculated.entries.filter((entry) => !dates.has(entry.date.toISOString().slice(0, 10)));
    const result = await tx.perDiemEntry.createMany({ data: entries.map((entry) => ({ ...entry, companyId: a.companyId, driverId: trip.driverId, tripId, policySource: policy.source, status: 'SUGGESTED' })), skipDuplicates: true });
    if (result.count) await this.audit.write(tx, a, 'Trip', tripId, 'PER_DIEM_GENERATED', { newValue: { count: result.count, policy: JSON.parse(JSON.stringify(policy)), entries: JSON.parse(JSON.stringify(entries)) } });
    return { created: result.count, reason: calculated.reason };
  }
  async clearSuggestions(tx: Transaction, a: Actor, tripId: string, includeRejected = false) {
    const where = { companyId: a.companyId, tripId, settlementId: null, settlementLineItem_perDiem: { none: {} }, policySource: { not: 'MANUAL' as const }, status: { in: includeRejected ? ['SUGGESTED', 'REJECTED'] as const : ['SUGGESTED'] as const } };
    const previous = await tx.perDiemEntry.findMany({ where: { ...where, status: { in: [...where.status.in] } } });
    if (!previous.length) return;
    await tx.perDiemEntry.deleteMany({ where: { companyId: a.companyId, id: { in: previous.map((entry) => entry.id) } } });
    await this.audit.write(tx, a, 'Trip', tripId, 'PER_DIEM_SUGGESTIONS_REPLACED', { oldValue: { entries: JSON.parse(JSON.stringify(previous)) } });
  }
  async summary(a: Actor, tripId: string) {
    const trip = found(await this.db.trip.findFirst({ where: { companyId: a.companyId, id: tripId }, include: { driver: true } }), 'Trip');
    const [policy, entries] = await Promise.all([
      this.policies.resolveEffectivePolicy(a.companyId, trip.driverId),
      this.db.perDiemEntry.findMany({ where: { companyId: a.companyId, tripId }, orderBy: { date: 'asc' }, include: { driver: { select: { id: true, firstName: true, lastName: true } }, trip: { select: { id: true, tripNumber: true } }, settlement: { select: { id: true, settlementNumber: true } } } }),
    ]);
    const suggested = entries.filter((entry) => entry.status === 'SUGGESTED');
    const reason = trip.status !== 'COMPLETED' ? 'TRIP_NOT_COMPLETED' : calculatePerDiems(policy, trip.actualStartDate, trip.actualEndDate).reason;
    return { tripId, tripNumber: trip.tripNumber, driver: { id: trip.driverId, name: `${trip.driver.firstName} ${trip.driver.lastName}` }, actualStartDate: trip.actualStartDate, actualEndDate: trip.actualEndDate, timezone: policy.timezone, enabled: policy.enabled, reason, entries, suggestedDays: suggested.length, suggestedTotal: sum(suggested.map((entry) => entry.amount)) };
  }
}
