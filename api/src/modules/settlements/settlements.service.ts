import { ErrorCode } from '../../common/domain/error-code.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { settlementTotals } from '../../common/domain/finance.js';
import { money } from '../../common/domain/money.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  aggregateMetrics,
  readDetail,
  readPage,
} from '../../common/query/read-model.js';
import { AuditService } from '../../database/audit.service.js';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { SequenceService } from '../../database/sequence.service.js';
import type { Actor } from '../auth/actor.js';
import {
  AdjustmentStatus,
  AdjustmentType,
} from '../expenses/expenses.enums.js';
import { recordPeriodPay } from '../fleet/driver-pay.js';
import { PerDiemStatus } from '../per-diems/per-diems.enums.js';
import {
  CreateSettlementDto,
  RecordPeriodPayDto,
  CorrectEarningDto,
  SettlementLineDto,
  SettlementPreviewQuery,
  UpdateSettlementDto,
} from './settlements.dto.js';
import { SettlementLineType, SettlementStatus } from './settlements.enums.js';
import {
  settlementReadOptions,
  settlementWhere,
} from './settlements.read-model.js';
@Injectable()
export class SettlementsService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(SequenceService) private readonly numbers: SequenceService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.driverSettlement, settlementWhere(a, q), q, {
      ...settlementReadOptions,
    });
  }
  async preview(a: Actor, q: SettlementPreviewQuery) {
    invariant(
      q.driverId && q.dateFrom && q.dateTo,
      ErrorCode.VALIDATION_ERROR,
      'Choose a driver and period.',
      422,
    );
    const driverId = q.driverId!,
      start = q.dateFrom!,
      end = q.dateTo!;
    this.period({ periodStart: start, periodEnd: end });
    return this.db.transaction(async (tx) => {
      found(
        await tx.driver.findFirst({
          where: { companyId: a.companyId, id: driverId, deletedAt: null },
        }),
        'Driver',
      );
      const endOfDay = new Date(end.getTime() + 86400000 - 1);
      const [earnings, adjustments, perDiems] = await Promise.all([
        tx.driverEarning.findMany({
          where: {
            companyId: a.companyId,
            driverId,
            earnedAt: { gte: start, lte: endOfDay },
            settlementLines: { none: {} },
          },
          orderBy: [{ earnedAt: 'asc' }, { id: 'asc' }],
          take: 201,
        }),
        tx.driverExpenseAdjustment.findMany({
          where: {
            companyId: a.companyId,
            driverId,
            status: AdjustmentStatus.PENDING,
            type: { not: AdjustmentType.NONE },
            expense: {
              date: { gte: start, lte: endOfDay },
            },
            settlementLineItem_expenseAdjustment: {
              none: {},
            },
          },
          include: { expense: true },
          take: 201,
        }),
        tx.perDiemEntry.findMany({
          where: {
            companyId: a.companyId,
            driverId,
            status: PerDiemStatus.APPROVED,
            settlementId: null,
            date: { gte: start, lte: endOfDay },
          },
          include: { trip: { select: { tripNumber: true } } },
          orderBy: { date: 'asc' },
          take: 201,
        }),
      ]);
      invariant(
        earnings.length <= 200 &&
          adjustments.length <= 200 &&
          perDiems.length <= 200,
        ErrorCode.PERIOD_TOO_LARGE,
        'Use a shorter settlement period to include every eligible source.',
        422,
      );
      const inputs: SettlementLineDto[] = [
        ...earnings.map((earning) => ({
          type: SettlementLineType.LOAD_PAY,
          earningId: earning.id,
          description: earning.description,
        })),
        ...adjustments.map((x) => ({
          type:
            x.type === AdjustmentType.REIMBURSE
              ? SettlementLineType.REIMBURSEMENT
              : SettlementLineType.DEDUCTION,
          expenseAdjustmentId: x.id,
          description: x.expense.description ?? 'Driver expense adjustment',
        })),
        ...perDiems.map((x) => ({
          type: SettlementLineType.PER_DIEM,
          perDiemId: x.id,
          description:
            'Per diem · ' +
            x.date.toISOString().slice(0, 10) +
            (x.trip ? ' · ' + x.trip.tripNumber : ' · Manual'),
        })),
      ];
      if (q.bonus && Number(q.bonus) > 0)
        inputs.push({
          type: SettlementLineType.BONUS,
          description: 'Bonus',
          amount: q.bonus,
        });
      if (q.advance && Number(q.advance) > 0)
        inputs.push({
          type: SettlementLineType.ADVANCE,
          description: 'Advance recovery',
          amount: q.advance,
        });
      if (q.otherEarnings && Number(q.otherEarnings) > 0)
        inputs.push({
          type: SettlementLineType.OTHER,
          description: 'Confirmed period earnings',
          amount: q.otherEarnings,
        });
      invariant(
        inputs.length <= 300,
        ErrorCode.PERIOD_TOO_LARGE,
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
      return {
        lines,
        totals: settlementTotals(lines),
        needsConfirmedPay: false,
      };
    });
  }
  recordPeriodPay(a: Actor, d: RecordPeriodPayDto) {
    return this.db.transaction((tx) => recordPeriodPay(tx, a, this.audit, d));
  }

  correctEarning(a: Actor, id: string, d: CorrectEarningDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.driverEarning.findFirst({
          where: { companyId: a.companyId, id },
          include: { settlementLines: true },
        }),
        'Driver earning',
      );
      invariant(
        !old.settlementLines.length,
        ErrorCode.INVALID_STATE,
        'Reserved, finalized, or paid earnings cannot be changed. Release a draft first, or record a separate settlement adjustment.',
      );
      invariant(
        d.reason.trim().length > 0,
        ErrorCode.VALIDATION_ERROR,
        'A correction reason is required.',
        422,
      );
      const row = await tx.driverEarning.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { amount: money(d.amount) },
      });
      await this.audit.write(tx, a, 'DriverEarning', id, 'EARNING_CORRECTED', {
        oldValue: {
          amount: old.amount.toString(),
          inputs: old.inputs,
          policyId: old.policyId,
        },
        newValue: { amount: row.amount.toString(), reason: d.reason },
      });
      return row;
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
        ErrorCode.INVALID_SETTLEMENT,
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
          include: {
            settlementLineItem_settlement: true,
          },
        }),
        'Settlement',
      );
      invariant(
        old.status === SettlementStatus.DRAFT,
        ErrorCode.INVALID_STATE,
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
          earningId: l.earningId ?? undefined,
          loadId: l.earningId ? undefined : (l.loadId ?? undefined),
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
        ErrorCode.INVALID_SETTLEMENT,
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
    found(
      await tx.driver.findFirst({
        where: { companyId, id: driverId, deletedAt: null },
      }),
      'Driver',
    );
    const rows = [];
    const sources = new Set<string>();
    for (const input of inputs) {
      const line = { ...input };
      const requestedLoadId = line.loadId;
      if (line.earningId) delete line.loadId;
      // Legacy load-linked requests resolve to the same historical earning.
      if (line.loadId && !line.earningId) {
        const earning = await tx.driverEarning.findFirst({
          where: { companyId, driverId, loadId: line.loadId },
        });
        invariant(
          earning,
          ErrorCode.PAY_INPUT_REQUIRED,
          'Use the earning returned by the settlement preview.',
          422,
        );
        line.earningId = earning.id;
        delete line.loadId;
      }

      const refs = [
        line.earningId,
        line.loadId,
        line.expenseAdjustmentId,
        line.perDiemId,
      ].filter(Boolean);
      invariant(
        refs.length <= 1,
        ErrorCode.INVALID_SETTLEMENT,
        'A settlement line must reference at most one source.',
        422,
      );
      const source = refs[0];
      if (source) {
        invariant(
          !sources.has(source),
          ErrorCode.DUPLICATE_SOURCE,
          'A settlement source cannot occur twice.',
          422,
        );
        sources.add(source);
        const duplicate = await tx.settlementLineItem.findFirst({
          where: {
            companyId,
            settlementId: settlementId ? { not: settlementId } : undefined,
            OR: [
              ...(line.earningId ? [{ earningId: line.earningId }] : []),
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
          ErrorCode.SOURCE_ALREADY_SETTLED,
          'This source is already reserved by another settlement.',
        );
      }
      let amount = line.amount ? money(line.amount) : undefined;
      if (line.earningId) {
        invariant(
          line.type === SettlementLineType.LOAD_PAY ||
            line.type === SettlementLineType.OTHER,
          ErrorCode.INVALID_SETTLEMENT,
          'Earnings require an earnings line type.',
          422,
        );
        const earning = found(
          await tx.driverEarning.findFirst({
            where: { companyId, driverId, id: line.earningId },
          }),
          'Driver earning',
        );
        invariant(
          !requestedLoadId || requestedLoadId === earning.loadId,
          ErrorCode.INVALID_SETTLEMENT,
          'The load must match the original earning.',
          422,
        );
        line.loadId = earning.loadId ?? undefined;
        invariant(
          this.inPeriod(earning.earnedAt, start, end),
          ErrorCode.INVALID_SETTLEMENT,
          'Earning date is outside this settlement period.',
          422,
        );
        invariant(
          !amount || amount.eq(earning.amount),
          ErrorCode.INVALID_SETTLEMENT,
          'Use the audited earning correction workflow to change earned pay.',
          422,
        );
        amount = earning.amount;
      } else if (line.expenseAdjustmentId) {
        const adjustment = found(
          await tx.driverExpenseAdjustment.findFirst({
            where: {
              companyId,
              id: line.expenseAdjustmentId,
              driverId,
              expense: { companyId },
            },
            include: { expense: true },
          }),
          'Expense adjustment',
        );
        invariant(
          adjustment.status === AdjustmentStatus.PENDING &&
            adjustment.type !== AdjustmentType.NONE,
          ErrorCode.SOURCE_ALREADY_SETTLED,
          'Adjustment is already settled.',
        );
        invariant(
          line.type ===
            (adjustment.type === AdjustmentType.REIMBURSE
              ? SettlementLineType.REIMBURSEMENT
              : SettlementLineType.DEDUCTION),
          ErrorCode.INVALID_SETTLEMENT,
          'Line type must match its expense adjustment.',
          422,
        );
        invariant(
          this.inPeriod(adjustment.expense.date, start, end),
          ErrorCode.INVALID_SETTLEMENT,
          'Expense date is outside this settlement period.',
          422,
        );
        amount = adjustment.amount;
      } else if (line.perDiemId) {
        invariant(
          line.type === SettlementLineType.PER_DIEM,
          ErrorCode.INVALID_SETTLEMENT,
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
          entry.status === PerDiemStatus.APPROVED &&
            (!entry.settlementId || entry.settlementId === settlementId),
          ErrorCode.SOURCE_ALREADY_SETTLED,
          'Per diem is not available for settlement.',
        );
        invariant(
          this.inPeriod(entry.date, start, end),
          ErrorCode.INVALID_SETTLEMENT,
          'Per diem date is outside this settlement period.',
          422,
        );
        amount = entry.amount;
      } else
        invariant(
          !isOneOf(line.type, [
            SettlementLineType.REIMBURSEMENT,
            SettlementLineType.PER_DIEM,
            SettlementLineType.LOAD_PAY,
          ]),
          ErrorCode.SOURCE_REQUIRED,
          'This line type requires its original source.',
          422,
        );
      invariant(
        amount !== undefined && amount.gte(0),
        ErrorCode.VALIDATION_ERROR,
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
    for (const line of lines)
      if (line.perDiemId)
        await this.audit.write(
          tx,
          a,
          'PerDiemEntry',
          line.perDiemId,
          'INCLUDED_IN_SETTLEMENT',
          { newValue: { settlementId } },
        );
  }
  transition(
    a: Actor,
    id: string,
    status: Exclude<SettlementStatus, typeof SettlementStatus.DRAFT>,
    paidDate?: Date,
  ) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.driverSettlement.findFirst({
          where: { companyId: a.companyId, id },
          include: {
            settlementLineItem_settlement: true,
          },
        }),
        'Settlement',
      );
      invariant(
        (status === SettlementStatus.APPROVED &&
          old.status === SettlementStatus.DRAFT) ||
          (status === SettlementStatus.PAID &&
            old.status === SettlementStatus.APPROVED),
        ErrorCode.INVALID_STATE,
        `Cannot change settlement from ${old.status} to ${status}.`,
      );
      if (status === SettlementStatus.PAID) {
        invariant(
          paidDate,
          ErrorCode.VALIDATION_ERROR,
          'Paid date is required.',
          422,
        );
        await tx.driverExpenseAdjustment.updateMany({
          where: {
            companyId: a.companyId,
            id: {
              in: old.settlementLineItem_settlement.flatMap((l) =>
                l.expenseAdjustmentId ? [l.expenseAdjustmentId] : [],
              ),
            },
          },
          data: { status: AdjustmentStatus.SETTLED },
        });
      }
      if (status === SettlementStatus.APPROVED) {
        const allowances = await tx.perDiemEntry.findMany({
          where: { companyId: a.companyId, settlementId: id },
        });
        await tx.perDiemEntry.updateMany({
          where: { companyId: a.companyId, settlementId: id },
          data: { status: PerDiemStatus.SETTLED },
        });
        for (const entry of allowances)
          await this.audit.write(
            tx,
            a,
            'PerDiemEntry',
            entry.id,
            PerDiemStatus.SETTLED,
            {
              oldValue: { status: entry.status, settlementId: id },
              newValue: {
                status: PerDiemStatus.SETTLED,
                settlementId: id,
              },
            },
          );
      }
      const result = await tx.driverSettlement.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          status,
          paidDate,
        },
      });
      await this.audit.write(tx, a, 'DriverSettlement', id, status, {
        oldValue: { status: old.status },
        newValue: { status },
      });
      return result;
    });
  }

  async delete(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      // 1. Find settlement
      found(
        await tx.driverSettlement.findFirst({
          where: {
            companyId: a.companyId,
            id,
          },
          select: {
            id: true,
            settlementNumber: true,
            driverId: true,
            status: true,
            paidDate: true,
            netPay: true,
          },
        }),
        'Settlement',
      );

      // Get adjustments belonging to the settlement
      const lineItems = await tx.settlementLineItem.findMany({
        where: {
          companyId: a.companyId,
          settlementId: id,
          expenseAdjustmentId: { not: null },
        },
        select: {
          expenseAdjustmentId: true,
        },
      });

      const adjustmentIds = lineItems
        .map((item) => item.expenseAdjustmentId)
        .filter((id): id is string => id !== null);

      // Delete the settlement line items
      await tx.settlementLineItem.deleteMany({
        where: {
          companyId: a.companyId,
          settlementId: id,
        },
      });

      // Release adjustments
      if (adjustmentIds.length) {
        await tx.driverExpenseAdjustment.updateMany({
          where: {
            companyId: a.companyId,
            id: { in: adjustmentIds },
          },
          data: {
            status: AdjustmentStatus.PENDING,
          },
        });
      }

      // 8. Delete settlement
      const result = await tx.driverSettlement.delete({
        where: {
          companyId_id: {
            companyId: a.companyId,
            id,
          },
        },
      });

      // 9. Preserve deletion audit
      await this.audit.write(
        tx,
        a,
        'DriverSettlement',
        id,
        'SETTLEMENT_DELETED',
        {},
      );

      return result;
    });
  }

  private period(d: { periodStart: Date; periodEnd: Date }) {
    invariant(
      d.periodStart <= d.periodEnd,
      ErrorCode.VALIDATION_ERROR,
      'Settlement end must follow its start.',
      422,
    );
  }
  private inPeriod(value: Date, start: Date, end: Date) {
    return value >= start && value.getTime() < end.getTime() + 86400000;
  }

  detail(a: Actor, id: string) {
    return readDetail(
      this.db.driverSettlement,
      { ...settlementWhere(a, new ListQuery()), id },
      { ...settlementReadOptions },
    );
  }

  async stats(a: Actor, q: ListQuery) {
    const where = settlementWhere(a, q),
      delegate = this.db.driverSettlement;
    const { count, totals } = aggregateMetrics(delegate, where);

    const [pending, paid, total] = await Promise.all([
      totals(['netPay'], {
        status: { in: [SettlementStatus.DRAFT, SettlementStatus.APPROVED] },
      }),
      totals(['netPay'], { status: SettlementStatus.PAID }),
      count(),
    ]);
    return { pending: pending.netPay, paid: paid.netPay, total };
  }
}
