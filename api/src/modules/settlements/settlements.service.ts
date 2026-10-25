import { Injectable, Inject } from '@nestjs/common';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { SequenceService } from '../../database/sequence.service.js';
import { AuditService } from '../../database/audit.service.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { money, splitMoney, sum } from '../../common/domain/money.js';
import { settlementTotals, driverPay } from '../../common/domain/finance.js';
import { loadMiles, tripMiles } from '../../common/domain/route.js';
import { paged, pageArgs } from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
import {
  CreateSettlementDto,
  UpdateSettlementDto,
  SettlementQuery,
  SettlementPreviewQuery,
  SettlementLineDto,
} from './settlements.dto.js';
@Injectable()
export class SettlementsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(SequenceService) private readonly numbers: SequenceService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  async list(a: Actor, q: SettlementQuery) {
    const where = {
      companyId: a.companyId,
      driverId: q.driverId,
      status: q.status,
    };
    const [rows, total] = await Promise.all([
      this.db.driverSettlement.findMany({ where, ...pageArgs(q) }),
      this.db.driverSettlement.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async preview(a: Actor, q: SettlementPreviewQuery) {
    invariant(
      q.driverId && q.dateFrom && q.dateTo,
      'VALIDATION_ERROR',
      'Choose a driver and period.',
      422,
    );
    const driverId = q.driverId!,
      start = q.dateFrom!,
      end = q.dateTo!;
    this.period({ periodStart: start, periodEnd: end });
    return this.db.transaction(async (tx) => {
      const driver = found(
        await tx.driver.findFirst({
          where: { companyId: a.companyId, id: driverId },
        }),
        'Driver',
      );
      const endOfDay = new Date(end.getTime() + 86400000 - 1);
      const [links, adjustments, perDiems] = await Promise.all([
        tx.tripLoad.findMany({
          where: {
            companyId: a.companyId,
            status: 'COMPLETED',
            trip: { driverId, endDate: { gte: start, lte: endOfDay } },
            load: {
              status: { in: ['DELIVERED', 'INVOICED', 'PAID'] },
              settlementLineItem_load: {
                none: { settlement: { status: { not: 'VOID' } } },
              },
            },
          },
          include: { load: true },
          take: 201,
        }),
        tx.driverExpenseAdjustment.findMany({
          where: {
            companyId: a.companyId,
            driverId,
            status: 'PENDING',
            type: { not: 'NONE' },
            expense: { deletedAt: null, date: { gte: start, lte: endOfDay } },
            settlementLineItem_expenseAdjustment: {
              none: { settlement: { status: { not: 'VOID' } } },
            },
          },
          include: { expense: true },
          take: 201,
        }),
        tx.perDiemEntry.findMany({
          where: {
            companyId: a.companyId,
            driverId,
            status: 'APPROVED',
            settlementId: null,
            date: { gte: start, lte: endOfDay },
          },
          include: { trip: { select: { tripNumber: true } } },
          orderBy: { date: 'asc' },
          take: 201,
        }),
      ]);
      invariant(
        links.length <= 200 &&
          adjustments.length <= 200 &&
          perDiems.length <= 200,
        'PERIOD_TOO_LARGE',
        'Use a shorter settlement period to include every eligible source.',
        422,
      );
      const needsConfirmedPay = ['HOURLY', 'SALARY', 'CUSTOM'].includes(
        driver.defaultPayMethod,
      );
      const inputs: SettlementLineDto[] = [
        ...(!needsConfirmedPay
          ? links.map((l) => ({
              type: 'LOAD_PAY' as const,
              loadId: l.loadId,
              description: 'Load pay · ' + l.load.loadNumber,
            }))
          : []),
        ...adjustments.map((x) => ({
          type:
            x.type === 'REIMBURSE'
              ? ('REIMBURSEMENT' as const)
              : ('DEDUCTION' as const),
          expenseAdjustmentId: x.id,
          description: x.expense.description ?? 'Driver expense adjustment',
        })),
        ...perDiems.map((x) => ({
          type: 'PER_DIEM' as const,
          perDiemId: x.id,
          description: 'Per diem · ' + x.date.toISOString().slice(0, 10) + (x.trip ? ' · ' + x.trip.tripNumber : ' · Manual'),
        })),
      ];
      if (q.bonus && Number(q.bonus) > 0)
        inputs.push({ type: 'BONUS', description: 'Bonus', amount: q.bonus });
      if (q.advance && Number(q.advance) > 0)
        inputs.push({
          type: 'ADVANCE',
          description: 'Advance recovery',
          amount: q.advance,
        });
      if (q.otherEarnings && Number(q.otherEarnings) > 0)
        inputs.push({
          type: 'OTHER',
          description: 'Confirmed period earnings',
          amount: q.otherEarnings,
        });
      invariant(
        inputs.length <= 300,
        'PERIOD_TOO_LARGE',
        'Use a shorter settlement period.',
        422,
      );
      const lines = await this.prepareLines(
        tx,
        a.companyId,
        driverId,
        start,
        end,
        inputs,
      );
      return { lines, totals: settlementTotals(lines), needsConfirmedPay };
    });
  }
  async get(a: Actor, id: string) {
    const settlement = found(
      await this.db.driverSettlement.findFirst({
        where: { companyId: a.companyId, id },
        include: { settlementLineItem_settlement: true, driver: true },
      }),
      'Settlement',
    );
    const { settlementLineItem_settlement, ...rest } = settlement;
    return { ...rest, lines: settlementLineItem_settlement };
  }
  create(a: Actor, d: CreateSettlementDto) {
    return this.db.transaction(async (tx) => {
      this.period(d);
      const lines = await this.prepareLines(
        tx,
        a.companyId,
        d.driverId,
        d.periodStart,
        d.periodEnd,
        d.lines,
      );
      const totals = settlementTotals(lines);
      invariant(
        totals.netPay.gte(0),
        'INVALID_SETTLEMENT',
        'Deductions exceed this settlement earnings.',
        422,
      );
      const settlement = await tx.driverSettlement.create({
        data: {
          companyId: a.companyId,
          driverId: d.driverId,
          periodStart: d.periodStart,
          periodEnd: d.periodEnd,
          settlementNumber: await this.numbers.next(
            tx,
            a.companyId,
            'settlement',
          ),
          ...totals,
        },
      });
      await tx.settlementLineItem.createMany({
        data: lines.map((line) => ({
          ...line,
          companyId: a.companyId,
          settlementId: settlement.id,
        })),
      });
      await this.reservePerDiems(tx, a, settlement.id, lines);
      await this.audit.write(
        tx,
        a,
        'DriverSettlement',
        settlement.id,
        'CREATE',
        { newValue: { netPay: totals.netPay.toString() } },
      );
      return settlement;
    });
  }
  update(a: Actor, id: string, d: UpdateSettlementDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.driverSettlement.findFirst({
          where: { companyId: a.companyId, id },
          include: { settlementLineItem_settlement: true },
        }),
        'Settlement',
      );
      invariant(
        old.status === 'DRAFT',
        'INVALID_STATE',
        'Only draft settlements can be edited.',
      );
      const next = { ...old, ...d };
      this.period(next);
      const inputs =
        d.lines ??
        old.settlementLineItem_settlement.map((l) => ({
          type: l.type,
          description: l.description,
          amount: l.amount.toString(),
          loadId: l.loadId ?? undefined,
          expenseAdjustmentId: l.expenseAdjustmentId ?? undefined,
          perDiemId: l.perDiemId ?? undefined,
        }));
      const lines = await this.prepareLines(
        tx,
        a.companyId,
        old.driverId,
        next.periodStart,
        next.periodEnd,
        inputs,
        id,
      );
      const totals = settlementTotals(lines);
      invariant(
        totals.netPay.gte(0),
        'INVALID_SETTLEMENT',
        'Deductions exceed this settlement earnings.',
        422,
      );
      await tx.perDiemEntry.updateMany({
        where: { companyId: a.companyId, settlementId: id },
        data: { settlementId: null },
      });
      await tx.settlementLineItem.deleteMany({
        where: { companyId: a.companyId, settlementId: id },
      });
      await tx.settlementLineItem.createMany({
        data: lines.map((line) => ({
          ...line,
          companyId: a.companyId,
          settlementId: id,
        })),
      });
      await this.reservePerDiems(tx, a, id, lines);
      const result = await tx.driverSettlement.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          periodStart: next.periodStart,
          periodEnd: next.periodEnd,
          ...totals,
        },
      });
      await this.audit.write(tx, a, 'DriverSettlement', id, 'UPDATE', {
        oldValue: { netPay: old.netPay.toString() },
        newValue: { netPay: totals.netPay.toString() },
      });
      return result;
    });
  }
  private async prepareLines(
    tx: Transaction,
    companyId: string,
    driverId: string,
    start: Date,
    end: Date,
    inputs: SettlementLineDto[],
    settlementId?: string,
  ) {
    const driver = found(
      await tx.driver.findFirst({ where: { companyId, id: driverId } }),
      'Driver',
    );
    const rows = [];
    const sources = new Set<string>();
    for (const line of inputs) {
      const refs = [
        line.loadId,
        line.expenseAdjustmentId,
        line.perDiemId,
      ].filter(Boolean);
      invariant(
        refs.length <= 1,
        'INVALID_SETTLEMENT',
        'A settlement line must reference at most one source.',
        422,
      );
      const source = refs[0];
      if (source) {
        invariant(
          !sources.has(source),
          'DUPLICATE_SOURCE',
          'A settlement source cannot occur twice.',
          422,
        );
        sources.add(source);
        const duplicate = await tx.settlementLineItem.findFirst({
          where: {
            companyId,
            settlementId: settlementId ? { not: settlementId } : undefined,
            settlement: { status: { not: 'VOID' } },
            OR: [
              ...(line.loadId ? [{ loadId: line.loadId }] : []),
              ...(line.expenseAdjustmentId
                ? [{ expenseAdjustmentId: line.expenseAdjustmentId }]
                : []),
              ...(line.perDiemId ? [{ perDiemId: line.perDiemId }] : []),
            ],
          },
        });
        invariant(
          !duplicate,
          'SOURCE_ALREADY_SETTLED',
          'This source is already reserved by another settlement.',
        );
      }
      let amount = line.amount ? money(line.amount) : undefined;
      if (line.loadId) {
        invariant(
          line.type === 'LOAD_PAY',
          'INVALID_SETTLEMENT',
          'Load sources require LOAD_PAY.',
          422,
        );
        const link = found(
          await tx.tripLoad.findFirst({
            where: {
              companyId,
              loadId: line.loadId,
              status: 'COMPLETED',
              trip: { driverId, companyId },
            },
            include: {
              load: true,
              trip: {
                include: {
                  tripSegment_trip: {
                    include: { tripSegmentLoad_tripSegment: true },
                  },
                  tripLoad_trip: {
                    where: { status: { not: 'REMOVED' } },
                    include: { load: true },
                  },
                },
              },
            },
          }),
          'Completed driver load',
        );
        const completed = link.trip.endDate;
        invariant(
          completed && this.inPeriod(completed, start, end),
          'INVALID_SETTLEMENT',
          'Load completion must fall within the settlement period.',
          422,
        );
        if (!amount) {
          const segments = link.trip.tripSegment_trip.map((s) => ({
            ...s,
            loadIds: s.tripSegmentLoad_tripSegment.map((l) => l.loadId),
          }));
          const assigned = link.trip.tripLoad_trip.map((v) => v.load);
          const estimate = driverPay(
            driver.defaultPayMethod,
            driver.defaultPayRate,
            tripMiles(segments).totalMiles,
            sum(assigned.map((v) => v.rate)),
          );
          invariant(
            estimate,
            'PAY_INPUT_REQUIRED',
            'Enter a confirmed amount for hourly, salary, or custom pay.',
            422,
          );
          const weights = assigned.map((v) =>
            driver.defaultPayMethod === 'PERCENTAGE'
              ? v.rate
              : loadMiles(v.id, segments),
          );
          amount = splitMoney(estimate, weights)[
            assigned.findIndex((v) => v.id === line.loadId)
          ];
        }
      } else if (line.expenseAdjustmentId) {
        const adjustment = found(
          await tx.driverExpenseAdjustment.findFirst({
            where: {
              companyId,
              id: line.expenseAdjustmentId,
              driverId,
              expense: { deletedAt: null, companyId },
            },
            include: { expense: true },
          }),
          'Expense adjustment',
        );
        invariant(
          adjustment.status === 'PENDING',
          'SOURCE_ALREADY_SETTLED',
          'Adjustment is already settled.',
        );
        invariant(
          line.type ===
            (adjustment.type === 'REIMBURSE' ? 'REIMBURSEMENT' : 'DEDUCTION'),
          'INVALID_SETTLEMENT',
          'Line type must match its expense adjustment.',
          422,
        );
        invariant(
          this.inPeriod(adjustment.expense.date, start, end),
          'INVALID_SETTLEMENT',
          'Expense date is outside this settlement period.',
          422,
        );
        amount = adjustment.amount;
      } else if (line.perDiemId) {
        invariant(
          line.type === 'PER_DIEM',
          'INVALID_SETTLEMENT',
          'Per diem sources require PER_DIEM.',
          422,
        );
        const entry = found(
          await tx.perDiemEntry.findFirst({
            where: { companyId, id: line.perDiemId, driverId },
          }),
          'Per diem',
        );
        invariant(
          entry.status === 'APPROVED' &&
            (!entry.settlementId || entry.settlementId === settlementId),
          'SOURCE_ALREADY_SETTLED',
          'Per diem is not available for settlement.',
        );
        invariant(
          this.inPeriod(entry.date, start, end),
          'INVALID_SETTLEMENT',
          'Per diem date is outside this settlement period.',
          422,
        );
        amount = entry.amount;
      } else
        invariant(
          !['REIMBURSEMENT', 'PER_DIEM', 'LOAD_PAY'].includes(line.type),
          'SOURCE_REQUIRED',
          'This line type requires its original source.',
          422,
        );
      invariant(
        amount !== undefined && amount.gte(0),
        'VALIDATION_ERROR',
        'Enter a nonnegative line amount.',
        422,
      );
      rows.push({ ...line, amount });
    }
    return rows;
  }
  private async reservePerDiems(
    tx: Transaction,
    a: Actor,
    settlementId: string,
    lines: { perDiemId?: string }[],
  ) {
    await tx.perDiemEntry.updateMany({
      where: {
        companyId: a.companyId,
        id: { in: lines.flatMap((l) => (l.perDiemId ? [l.perDiemId] : [])) },
      },
      data: { settlementId },
    });
    for (const line of lines) if (line.perDiemId) await this.audit.write(tx, a, 'PerDiemEntry', line.perDiemId, 'INCLUDED_IN_SETTLEMENT', { newValue: { settlementId } });
  }
  transition(
    a: Actor,
    id: string,
    status: 'APPROVED' | 'PAID' | 'VOID',
    paidDate?: Date,
  ) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.driverSettlement.findFirst({
          where: { companyId: a.companyId, id },
          include: { settlementLineItem_settlement: true },
        }),
        'Settlement',
      );
      invariant(
        status === 'APPROVED'
          ? old.status === 'DRAFT'
          : status === 'PAID'
            ? old.status === 'APPROVED'
            : ['DRAFT', 'APPROVED'].includes(old.status),
        'INVALID_STATE',
        `Cannot change settlement from ${old.status} to ${status}.`,
      );
      if (status === 'PAID') {
        invariant(paidDate, 'VALIDATION_ERROR', 'Paid date is required.', 422);
        await tx.driverExpenseAdjustment.updateMany({
          where: {
            companyId: a.companyId,
            id: {
              in: old.settlementLineItem_settlement.flatMap((l) =>
                l.expenseAdjustmentId ? [l.expenseAdjustmentId] : [],
              ),
            },
          },
          data: { status: 'SETTLED' },
        });

      }
      const allowances = await tx.perDiemEntry.findMany({ where: { companyId: a.companyId, settlementId: id } });
      if (status === 'APPROVED') {
        await tx.perDiemEntry.updateMany({ where: { companyId: a.companyId, settlementId: id }, data: { status: 'SETTLED' } });
      }
      if (status === 'APPROVED' || status === 'VOID') {
        for (const entry of allowances) await this.audit.write(tx, a, 'PerDiemEntry', entry.id, status === 'VOID' ? 'SETTLEMENT_VOIDED' : 'SETTLED', { oldValue: { status: entry.status, settlementId: id }, newValue: { status: status === 'VOID' ? 'APPROVED' : 'SETTLED', settlementId: status === 'VOID' ? null : id } });
      }
      if (status === 'VOID')
        await tx.perDiemEntry.updateMany({
          where: { companyId: a.companyId, settlementId: id },
          data: { settlementId: null, status: 'APPROVED' },
        });
      const result = await tx.driverSettlement.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { status, paidDate },
      });
      await this.audit.write(tx, a, 'DriverSettlement', id, status);
      return result;
    });
  }
  private period(d: { periodStart: Date; periodEnd: Date }) {
    invariant(
      d.periodStart <= d.periodEnd,
      'VALIDATION_ERROR',
      'Settlement end must follow its start.',
      422,
    );
  }
  private inPeriod(value: Date, start: Date, end: Date) {
    return value >= start && value.getTime() < end.getTime() + 86400000;
  }
}
