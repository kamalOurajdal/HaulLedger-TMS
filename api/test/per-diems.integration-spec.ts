import { SettlementPreviewQuery } from '../src/modules/settlements/settlements.dto.js';
import { Test } from '@nestjs/testing';
import type { INestApplicationContext } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { PerDiemsService } from '../src/modules/per-diems/per-diems.service.js';
import { PerDiemPolicyService } from '../src/modules/per-diems/per-diem-policy.service.js';
import { PerDiemSuggestionService } from '../src/modules/per-diems/per-diem-suggestion.service.js';
import { TripsService } from '../src/modules/trips/trips.service.js';
import { SettlementsService } from '../src/modules/settlements/settlements.service.js';
import { PerDiemQuery } from '../src/modules/per-diems/per-diem.dto.js';
import { fixture } from './fixtures.js';
let app: INestApplicationContext,
  db: PrismaService,
  entries: PerDiemsService,
  policies: PerDiemPolicyService,
  suggestions: PerDiemSuggestionService,
  trips: TripsService,
  settlements: SettlementsService;
let f: Awaited<ReturnType<typeof fixture>>;
const policy = {
  enabled: true,
  defaultDailyRate: '80',
  departureDayPercent: '75',
  fullDayPercent: '100',
  returnDayPercent: '75',
  requireOvernightTravel: true,
  autoSuggestOnTripCompletion: true,
};
const start = new Date('2026-10-20T14:00:00Z'),
  end = new Date('2026-10-23T20:00:00Z');
beforeAll(async () => {
  app = await Test.createTestingModule({ imports: [AppModule] }).compile();
  await app.init();
  db = app.get(PrismaService);
  entries = app.get(PerDiemsService);
  policies = app.get(PerDiemPolicyService);
  suggestions = app.get(PerDiemSuggestionService);
  trips = app.get(TripsService);
  settlements = app.get(SettlementsService);
});
beforeEach(async () => {
  f = await fixture(db);
  await policies.saveCompanyPolicy(f.actor, policy);
});
afterAll(async () => {
  await app?.close();
});
async function complete() {
  const trip = await trips.create(f.actor, {
    driverId: f.driver.id,
    truckId: f.truck.id,
    startDate: start,
  });
  await trips.startTrip(f.actor, trip.id, {
    startDate: start,
    startOdometer: '520410',
  });
  await trips.completeTrip(f.actor, trip.id, {
    endDate: end,
    endOdometer: '521184',
    loadOutcomes: [],
  });
  return trip;
}
async function list(tripId?: string) {
  return (
    await entries.list(
      f.actor,
      Object.assign(new PerDiemQuery(), { tripId, pageSize: 100 }),
    )
  ).data;
}
const manual = (date = '2026-10-22') =>
  entries.create(f.actor, {
    driverId: f.driver.id,
    date: new Date(date),
    baseRate: '80',
    percentage: '75',
  });
const settlementInput = (id: string) => ({
  driverId: f.driver.id,
  periodStart: new Date('2026-10-20'),
  periodEnd: new Date('2026-10-23'),
  lines: [
    {
      type: 'PER_DIEM' as const,
      perDiemId: id,
      description: 'Travel allowance',
    },
  ],
});
describe('per diem policy, review and settlement workflow', () => {
  it('inherits dynamically, stores no copied values and supports custom / disabled drivers', async () => {
    expect(
      (
        await policies.resolveEffectivePolicy(f.actor.companyId, f.driver.id)
      ).dailyRate.toString(),
    ).toBe('80');
    await policies.updateDriverConfig(f.actor, f.driver.id, {
      enabled: true,
      policyMode: 'CUSTOM',
      customDailyRate: '75',
      customDepartureDayPercent: '50',
      customFullDayPercent: '100',
      customReturnDayPercent: '50',
    });
    expect(
      (
        await policies.resolveEffectivePolicy(f.actor.companyId, f.driver.id)
      ).dailyRate.toString(),
    ).toBe('75');
    await policies.updateDriverConfig(f.actor, f.driver.id, {
      enabled: true,
      policyMode: 'COMPANY_DEFAULT',
      customDailyRate: '75',
    });
    expect(
      (await policies.getDriverConfig(f.actor.companyId, f.driver.id))
        .customDailyRate,
    ).toBeNull();
    await policies.saveCompanyPolicy(f.actor, {
      ...policy,
      defaultDailyRate: '85',
    });
    expect(
      (
        await policies.resolveEffectivePolicy(f.actor.companyId, f.driver.id)
      ).dailyRate.toString(),
    ).toBe('85');
    await policies.updateDriverConfig(f.actor, f.driver.id, {
      enabled: false,
      policyMode: 'COMPANY_DEFAULT',
    });
    const trip = await complete();
    expect((await suggestions.summary(f.actor, trip.id)).reason).toBe(
      'DISABLED',
    );
    expect(await list()).toHaveLength(0);
  });
  it('generates on completion, is race-safe and preserves snapshots after policy changes', async () => {
    const trip = await complete();
    const rows = await list(trip.id);
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => r.amount.toString()).sort()).toEqual([
      '60',
      '60',
      '80',
      '80',
    ]);
    await Promise.all([
      suggestions.generateForTrip(f.actor, trip.id),
      suggestions.generateForTrip(f.actor, trip.id),
    ]);
    expect(await list(trip.id)).toHaveLength(4);
    await policies.saveCompanyPolicy(f.actor, {
      ...policy,
      defaultDailyRate: '85',
    });
    await suggestions.generateForTrip(f.actor, trip.id);
    expect(
      (await list(trip.id)).map((r) => r.amount.toString()).sort(),
    ).toEqual(['60', '60', '80', '80']);
  });
  it('honors auto-suggest off and permits explicit generation', async () => {
    await policies.saveCompanyPolicy(f.actor, {
      ...policy,
      autoSuggestOnTripCompletion: false,
    });
    const trip = await complete();
    expect(await list()).toHaveLength(0);
    await suggestions.generateForTrip(f.actor, trip.id);
    expect(await list()).toHaveLength(4);
  });
  it('protects approved and manual entries while replacing suggestions on regeneration', async () => {
    const trip = await complete();
    const [approved, suggested] = await list(trip.id);
    const manualEntry = await manual();
    await entries.transition(f.actor, { ids: [approved!.id] }, 'approve');
    await policies.saveCompanyPolicy(f.actor, {
      ...policy,
      defaultDailyRate: '100',
    });
    await trips.updateActualDates(f.actor, trip.id, {
      actualStartDate: start,
      actualEndDate: end,
    });
    expect(
      (await entries.get(f.actor, approved!.id)).amount.equals(
        approved!.amount,
      ),
    ).toBe(true);
    await suggestions.generateForTrip(f.actor, trip.id, {
      regenerate: true,
    });
    expect(await db.perDiemEntry.count({ where: { id: suggested!.id } })).toBe(
      0,
    );
    expect((await entries.get(f.actor, approved!.id)).status).toBe('APPROVED');
    expect(
      (await entries.get(f.actor, manualEntry.id)).amount.equals(
        manualEntry.amount,
      ),
    ).toBe(true);
  });
  it('calculates manual amounts and requires explicit return to review before editing approval', async () => {
    const row = await manual();
    expect(row.amount.toString()).toBe('60');
    expect(row.status).toBe('SUGGESTED');
    expect(row.policySource).toBe('MANUAL');
    await entries.transition(f.actor, { ids: [row.id] }, 'approve');
    await expect(
      entries.update(f.actor, row.id, {
        driverId: row.driverId,
        date: row.date,
        baseRate: '100',
        percentage: '75',
      }),
    ).rejects.toMatchObject({ code: 'PER_DIEM_LOCKED' });
    await entries.transition(f.actor, { ids: [row.id] }, 'revise');
    await entries.update(f.actor, row.id, {
      driverId: row.driverId,
      date: row.date,
      baseRate: '100',
      percentage: '75',
    });
    expect((await entries.get(f.actor, row.id)).amount.toString()).toBe('75');
    await expect(manual()).rejects.toMatchObject({
      code: 'DUPLICATE_PER_DIEM',
    });
  });
  it('validates every bulk entry, tenant, driver/trip link and manager permission', async () => {
    const other = await fixture(db);
    const row = await manual();
    await expect(entries.get(other.actor, row.id)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(
      entries.transition(other.actor, { ids: [row.id] }, 'approve'),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      entries.create(f.actor, {
        driverId: other.driver.id,
        date: start,
        baseRate: '80',
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      policies.resolveEffectivePolicy(other.actor.companyId, f.driver.id),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    for (const role of ['DISPATCHER', 'VIEWER', 'DRIVER'] as const) {
      expect(() =>
        entries.transition({ ...f.actor, role }, { ids: [row.id] }, 'approve'),
      ).toThrow('Your role');
      expect(() =>
        policies.saveCompanyPolicy({ ...f.actor, role }, policy),
      ).toThrow('Your role');
    }
    await expect(
      entries.transition(
        f.actor,
        { ids: [row.id, other.driver.id] },
        'approve',
      ),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await entries.get(f.actor, row.id)).status).toBe('SUGGESTED');
  });
  it('settles approved entries once, releases them on deletion and allows a replacement settlement', async () => {
    const row = await manual();
    const removed = await manual('2026-10-21');
    const pending = await manual('2026-10-23');
    await entries.transition(f.actor, { ids: [row.id] }, 'approve');
    await entries.delete(f.actor, removed.id);
    const preview = await settlements.preview(
      f.actor,
      Object.assign(new SettlementPreviewQuery(), {
        driverId: f.driver.id,
        dateFrom: new Date('2026-10-20'),
        dateTo: new Date('2026-10-23'),
      }),
    );
    expect(
      preview.lines
        .filter((l) => l.type === 'PER_DIEM')
        .map((l) => l.perDiemId),
    ).toEqual([row.id]);
    await expect(
      settlements.create(f.actor, settlementInput(pending.id)),
    ).rejects.toThrow();
    const settlement = await settlements.create(
      f.actor,
      settlementInput(row.id),
    );
    await expect(
      settlements.create(f.actor, settlementInput(row.id)),
    ).rejects.toThrow();
    await expect(
      entries.transition(f.actor, { ids: [row.id] }, 'revise'),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    await settlements.transition(f.actor, settlement.id, 'APPROVED');
    expect((await entries.get(f.actor, row.id)).status).toBe('SETTLED');
    await expect(
      entries.update(f.actor, row.id, {
        driverId: row.driverId,
        date: row.date,
        baseRate: '99',
        percentage: '100',
      }),
    ).rejects.toMatchObject({ code: 'PER_DIEM_LOCKED' });
    await settlements.delete(f.actor, settlement.id);
    expect(await entries.get(f.actor, row.id)).toMatchObject({
      status: 'APPROVED',
      settlementId: null,
    });
    expect(
      await db.driverSettlement.count({ where: { id: settlement.id } }),
    ).toBe(0);
    expect(
      await db.settlementLineItem.count({
        where: { settlementId: settlement.id },
      }),
    ).toBe(0);
    const replacement = await settlements.create(
      f.actor,
      settlementInput(row.id),
    );
    await settlements.transition(f.actor, replacement.id, 'APPROVED');
    await settlements.transition(f.actor, replacement.id, 'PAID', end);
    expect((await settlements.get(f.actor, replacement.id)).status).toBe(
      'PAID',
    );
    expect(
      await db.expense.count({ where: { companyId: f.actor.companyId } }),
    ).toBe(0);
    expect(
      (
        await db.auditLog.findMany({
          where: { companyId: f.actor.companyId, entityId: row.id },
        })
      ).map((r) => r.action),
    ).toEqual(
      expect.arrayContaining([
        'MANUALLY_CREATED',
        'APPROVE',
        'INCLUDED_IN_SETTLEMENT',
        'SETTLED',
      ]),
    );
  });
  it('never changes settled snapshots when regenerating a completed trip', async () => {
    const trip = await complete();
    const row = (await list())[0]!;
    await entries.transition(f.actor, { ids: [row.id] }, 'approve');
    const settlement = await settlements.create(
      f.actor,
      settlementInput(row.id),
    );
    await settlements.transition(f.actor, settlement.id, 'APPROVED');
    await policies.saveCompanyPolicy(f.actor, {
      ...policy,
      defaultDailyRate: '200',
    });
    await suggestions.generateForTrip(f.actor, trip.id, {
      regenerate: true,
    });
    const unchanged = await entries.get(f.actor, row.id);
    expect(unchanged.status).toBe('SETTLED');
    expect(unchanged.amount.equals(row.amount)).toBe(true);
  });
});
