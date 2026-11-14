import { Test } from '@nestjs/testing';
import type { INestApplicationContext } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';
import { ApiValidationPipe } from '../src/common/dto/validation.pipe.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { SettlementPreviewQuery } from '../src/modules/settlements/settlements.dto.js';
import { SettlementsService } from '../src/modules/settlements/settlements.service.js';
import { fixture } from './fixtures.js';

let app: INestApplicationContext;
let db: PrismaService;
let settlements: SettlementsService;
let f: Awaited<ReturnType<typeof fixture>>;

beforeAll(async () => {
  app = await Test.createTestingModule({ imports: [AppModule] }).compile();
  await app.init();
  db = app.get(PrismaService);
  settlements = app.get(SettlementsService);
});

beforeEach(async () => {
  f = await fixture(db);
});

afterAll(async () => {
  await app?.close();
});

async function preview() {
  const query = (await new ApiValidationPipe().transform(
    {
      driverId: f.driver.id,
      dateFrom: '2026-11-01',
      dateTo: '2026-11-14',
      bonus: '0',
      advance: '0',
      otherEarnings: '0',
    },
    { type: 'query', metatype: SettlementPreviewQuery },
  )) as SettlementPreviewQuery;
  return settlements.preview(f.actor, query);
}

describe('settlement preview', () => {
  it('returns an empty preview when no sources are eligible', async () => {
    const result = await preview();
    expect(result.lines).toEqual([]);
    expect(result.totals.netPay.toString()).toBe('0');
  });

  it('includes pending expense adjustments within the period', async () => {
    const adjustments = [];
    for (const [type, amount, date, status] of [
      ['REIMBURSE', '75', '2026-11-01', 'PENDING'],
      ['DEDUCT', '20', '2026-11-14', 'PENDING'],
      ['REIMBURSE', '100', '2026-11-15', 'PENDING'],
      ['REIMBURSE', '100', '2026-11-10', 'SETTLED'],
    ] as const) {
      const expense = await db.expense.create({
        data: {
          companyId: f.actor.companyId,
          categoryId: f.categories.OTHER,
          driverId: f.driver.id,
          date: new Date(date),
          amount,
          description: 'Driver expense',
        },
      });
      adjustments.push(
        await db.driverExpenseAdjustment.create({
          data: {
            companyId: f.actor.companyId,
            driverId: f.driver.id,
            expenseId: expense.id,
            type,
            amount,
            status,
          },
        }),
      );
    }

    const result = await preview();
    expect(result.lines.map((line) => line.expenseAdjustmentId).sort()).toEqual(
      adjustments
        .slice(0, 2)
        .map((adjustment) => adjustment.id)
        .sort(),
    );
    expect(result.totals.reimbursements.toString()).toBe('75');
    expect(result.totals.deductions.toString()).toBe('20');
    expect(result.totals.netPay.toString()).toBe('55');
  });
});
