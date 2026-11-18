import { perDiemSettlementInclude } from './per-diems.includes.js';
import { Inject, Injectable } from '@nestjs/common';
import { found } from '../../common/domain/domain-error.js';
import { sum } from '../../common/domain/money.js';
import { AuditService } from '../../database/audit.service.js';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { TripStatus } from '../trips/trips.enums.js';
import { calculatePerDiems } from './per-diem-calculator.js';
import {
  PerDiemPolicyService,
  requirePerDiemManager,
} from './per-diem-policy.service.js';
import type { GeneratePerDiemDto } from './per-diem.dto.js';
import {
  PerDiemPolicySource,
  PerDiemStatus,
  SuggestionReason,
} from './per-diems.enums.js';

@Injectable()
export class PerDiemSuggestionService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(PerDiemPolicyService)
    private readonly policies: PerDiemPolicyService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  generateForTrip(a: Actor, tripId: string, options: GeneratePerDiemDto = {}) {
    requirePerDiemManager(a);
    return this.db.transaction((tx) =>
      this.generateInTransaction(tx, a, tripId, options),
    );
  }
  /**
   * Generate per-diem suggestions only for a completed, assigned trip. Regeneration removes only unapproved automatic suggestions; retained completion dates on other statuses authorize no allowance.
   */
  async generateInTransaction(
    tx: Transaction,
    a: Actor,
    tripId: string,
    options: GeneratePerDiemDto & { automatic?: boolean } = {},
  ) {
    const trip = found(
      await tx.trip.findFirst({
        where: { companyId: a.companyId, id: tripId },
      }),
      'Trip',
    );
    if (options.regenerate) await this.clearSuggestions(tx, a, tripId);
    // Retained completion dates on a plan or aborted trip do not authorize per diem.
    if (trip.status !== TripStatus.COMPLETED || !trip.driverId)
      return { created: 0, reason: SuggestionReason.TRIP_NOT_COMPLETED };
    const driverId = trip.driverId;
    const policy = await this.policies.resolveEffectivePolicy(
      a.companyId,
      driverId,
      tx,
    );
    if (options.automatic && !policy.autoSuggestOnTripCompletion)
      return { created: 0, reason: SuggestionReason.AUTO_SUGGEST_DISABLED };
    const calculated = calculatePerDiems(policy, trip.startDate, trip.endDate);
    const existing = await tx.perDiemEntry.findMany({
      where: { companyId: a.companyId, tripId, driverId: trip.driverId },
      select: { date: true },
    });
    const dates = new Set(
      existing.map((entry) => entry.date.toISOString().slice(0, 10)),
    );
    const entries = calculated.entries.filter(
      (entry) => !dates.has(entry.date.toISOString().slice(0, 10)),
    );
    const result = await tx.perDiemEntry.createMany({
      data: entries.map((entry) => ({
        ...entry,
        companyId: a.companyId,
        driverId,
        tripId,
        policySource: policy.source,
        status: PerDiemStatus.SUGGESTED,
      })),
      skipDuplicates: true,
    });
    if (result.count)
      await this.audit.write(tx, a, 'Trip', tripId, 'PER_DIEM_GENERATED', {
        newValue: {
          count: result.count,
          policy: JSON.parse(JSON.stringify(policy)),
          entries: JSON.parse(JSON.stringify(entries)),
        },
      });
    return { created: result.count, reason: calculated.reason };
  }
  async clearSuggestions(tx: Transaction, a: Actor, tripId: string) {
    const where = {
      companyId: a.companyId,
      tripId,
      settlementId: null,
      approvedAt: null,
      approvedByUserId: null,
      settlementLineItem_perDiem: { none: {} },
      policySource: { not: PerDiemPolicySource.MANUAL },
      status: PerDiemStatus.SUGGESTED,
    };
    const previous = await tx.perDiemEntry.findMany({
      where,
    });
    if (!previous.length) return;
    await tx.perDiemEntry.deleteMany({
      where: {
        companyId: a.companyId,
        id: { in: previous.map((entry) => entry.id) },
      },
    });
    await this.audit.write(
      tx,
      a,
      'Trip',
      tripId,
      'PER_DIEM_SUGGESTIONS_REPLACED',
      { oldValue: { entries: JSON.parse(JSON.stringify(previous)) } },
    );
  }
  /**
   * Return company-scoped trip allowance information, including an unassigned planning state. Provisional completion dates never make a noncompleted trip eligible for generation.
   */
  async summary(a: Actor, tripId: string) {
    const trip = found(
      await this.db.trip.findFirst({
        where: { companyId: a.companyId, id: tripId },
        include: { driver: true },
      }),
      'Trip',
    );
    const [policy, entries] = await Promise.all([
      this.policies.resolveEffectivePolicy(a.companyId, trip.driverId),
      this.db.perDiemEntry.findMany({
        where: { companyId: a.companyId, tripId },
        orderBy: { date: 'asc' },
        include: {
          driver: {
            select: { id: true, name: true, firstName: true, lastName: true },
          },
          trip: { select: { id: true, tripNumber: true } },
          ...perDiemSettlementInclude,
        },
      }),
    ]);
    const suggested = entries.filter(
      (entry) => entry.status === PerDiemStatus.SUGGESTED,
    );
    const reason =
      trip.status !== TripStatus.COMPLETED
        ? SuggestionReason.TRIP_NOT_COMPLETED
        : calculatePerDiems(policy, trip.startDate, trip.endDate).reason;
    return {
      tripId,
      tripNumber: trip.tripNumber,
      driver: {
        id: trip.driverId,
        name: trip.driver?.name ?? 'Unassigned',
      },
      actualStartDate: trip.startDate,
      actualEndDate: trip.endDate,
      timezone: policy.timezone,
      enabled: policy.enabled,
      reason,
      entries,
      suggestedDays: suggested.length,
      suggestedTotal: sum(suggested.map((entry) => entry.amount)),
    };
  }
}
