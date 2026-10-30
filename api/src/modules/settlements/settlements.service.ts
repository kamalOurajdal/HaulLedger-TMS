import { ErrorCode } from '../../common/domain/error-code.js';
import {
  assertEligible,
  lifecycleReason,
} from '../../common/domain/lifecycle.js';
import {
  settlementLifecycle,
  settlementLifecycleInclude,
} from './settlements.lifecycle.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { isOneOf } from '../../common/domain/enum-values.js';
import { driverPay, settlementTotals } from '../../common/domain/finance.js';
import { money } from '../../common/domain/money.js';
import { calculateTripMiles } from '../../common/domain/trip-mileage.js';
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
import { PayMethod } from '../fleet/fleet.enums.js';
import { LoadStatus } from '../loads/loads.enums.js';
import { PerDiemStatus } from '../per-diems/per-diems.enums.js';
import { TripLoadStatus } from '../trips/trips.enums.js';
import {
  CreateSettlementDto,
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
      const driver = found(
        await tx.driver.findFirst({
          where: { companyId: a.companyId, id: driverId, deletedAt: null },
        }),
        'Driver',
      );
      const endOfDay = new Date(end.getTime() + 86400000 - 1);
      const [links, adjustments, perDiems] = await Promise.all([
        tx.tripLoad.findMany({
          where: {
            companyId: a.companyId,
            status: TripLoadStatus.COMPLETED,
            trip: { driverId, endDate: { gte: start, lte: endOfDay } },
            load: {
              status: {
                in: [
                  LoadStatus.DELIVERED,
                  LoadStatus.INVOICED,
                  LoadStatus.PAID,
                ],
              },
              settlementLineItem_load: {
                none: {
                  settlement: {
                    deletedAt: null,
                    status: { not: SettlementStatus.VOID },
                  },
                },
              },
            },
          },
          include: {
            load: true,
            trip: {
              include: {
                tripLoad_trip: {
                  where: { status: { not: TripLoadStatus.REMOVED } },
                },
              },
            },
          },
          take: 201,
        }),
        tx.driverExpenseAdjustment.findMany({
          where: {
            companyId: a.companyId,
            driverId,
            status: AdjustmentStatus.PENDING,
            type: { not: AdjustmentType.NONE },
            expense: {
              deletedAt: null,
              voidedAt: null,
              date: { gte: start, lte: endOfDay },
            },
            settlementLineItem_expenseAdjustment: {
              none: {
                settlement: {
                  deletedAt: null,
                  status: { not: SettlementStatus.VOID },
                },
              },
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
            deletedAt: null,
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
        ErrorCode.PERIOD_TOO_LARGE,
        'Use a shorter settlement period to include every eligible source.',
        422,
      );
      const needsConfirmedPay = isOneOf(driver.defaultPayMethod, [
        PayMethod.HOURLY,
        PayMethod.SALARY,
        PayMethod.CUSTOM,
      ]);
      const confirmationIds = new Set(
        links
          .filter(
            (link) =>
              !needsConfirmedPay &&
              driver.defaultPayMethod !== PayMethod.PERCENTAGE &&
              (link.trip.tripLoad_trip.length > 1 ||
                (driver.defaultPayMethod === PayMethod.PER_MILE &&
                  calculateTripMiles(link.trip) === null)),
          )
          .map((link) => link.loadId),
      );
      const inputs: SettlementLineDto[] = [
        ...(!needsConfirmedPay
          ? links.map((l) => ({
              type: SettlementLineType.LOAD_PAY,
              loadId: l.loadId,
              description: 'Load pay · ' + l.load.loadNumber,
              ...(confirmationIds.has(l.loadId) ? { amount: '0' } : {}),
            }))
          : []),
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
        lines: lines.map((line) => ({
          ...line,
          requiresAmountConfirmation:
            !!line.loadId && confirmationIds.has(line.loadId),
        })),
        totals: settlementTotals(lines),
        needsConfirmedPay: needsConfirmedPay || confirmationIds.size > 0,
      };
    });
  }
  async get(a: Actor, id: string) {
    const settlement = found(
      await this.db.driverSettlement.findFirst({
        where: { companyId: a.companyId, id, deletedAt: null },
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
          where: { companyId: a.companyId, id, deletedAt: null },
          include: {
            ...settlementLifecycleInclude,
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
    const driver = found(
      await tx.driver.findFirst({
        where: { companyId, id: driverId, deletedAt: null },
      }),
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
            settlement: {
              deletedAt: null,
              status: { not: SettlementStatus.VOID },
            },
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
          ErrorCode.SOURCE_ALREADY_SETTLED,
          'This source is already reserved by another settlement.',
        );
      }
      let amount = line.amount ? money(line.amount) : undefined;
      if (line.loadId) {
        invariant(
          line.type === SettlementLineType.LOAD_PAY,
          ErrorCode.INVALID_SETTLEMENT,
          'Load sources require LOAD_PAY.',
          422,
        );
        const link = found(
          await tx.tripLoad.findFirst({
            where: {
              companyId,
              loadId: line.loadId,
              status: TripLoadStatus.COMPLETED,
              trip: { driverId, companyId },
            },
            include: {
              load: true,
              trip: {
                include: {
                  tripLoad_trip: {
                    where: { status: { not: TripLoadStatus.REMOVED } },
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
          ErrorCode.INVALID_SETTLEMENT,
          'Load completion must fall within the settlement period.',
          422,
        );
        if (!amount) {
          const assigned = link.trip.tripLoad_trip.map((v) => v.load);
          const miles = calculateTripMiles(link.trip);
          // Settlement amounts remain load-linked; multi-load mileage/flat pay needs confirmation.
          invariant(
            driver.defaultPayMethod === PayMethod.PERCENTAGE ||
              assigned.length === 1,
            ErrorCode.PAY_INPUT_REQUIRED,
            'Enter a confirmed pay amount for each load on a multi-load trip.',
            422,
          );
          invariant(
            driver.defaultPayMethod !== PayMethod.PER_MILE || miles !== null,
            ErrorCode.PAY_INPUT_REQUIRED,
            'Complete the trip with odometer readings before calculating mileage pay.',
            422,
          );
          const estimate = driverPay(
            driver.defaultPayMethod,
            driver.defaultPayRate,
            miles ?? 0,
            link.load.rate,
          );
          invariant(
            estimate,
            ErrorCode.PAY_INPUT_REQUIRED,
            'Enter a confirmed amount for hourly, salary, or custom pay.',
            422,
          );
          amount = estimate;
        }
      } else if (line.expenseAdjustmentId) {
        const adjustment = found(
          await tx.driverExpenseAdjustment.findFirst({
            where: {
              companyId,
              id: line.expenseAdjustmentId,
              driverId,
              expense: { deletedAt: null, voidedAt: null, companyId },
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
            where: { companyId, id: line.perDiemId, driverId, deletedAt: null },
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
    reason?: string,
  ) {
    if (status === SettlementStatus.VOID) reason = lifecycleReason(reason!);
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.driverSettlement.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: {
            ...settlementLifecycleInclude,
            settlementLineItem_settlement: true,
          },
        }),
        'Settlement',
      );
      invariant(
        status === SettlementStatus.APPROVED
          ? old.status === SettlementStatus.DRAFT
          : status === SettlementStatus.PAID
            ? old.status === SettlementStatus.APPROVED
            : isOneOf(old.status, [
                SettlementStatus.DRAFT,
                SettlementStatus.APPROVED,
              ]),
        ErrorCode.INVALID_STATE,
        `Cannot change settlement from ${old.status} to ${status}.`,
      );
      if (status === SettlementStatus.VOID) {
        invariant(
          old.status === SettlementStatus.APPROVED && !old.paidDate,
          ErrorCode.INVALID_STATE,
          'Only approved, unpaid settlements can be voided. Delete an unused draft or use a payment correction workflow for paid settlements.',
        );
        assertEligible(settlementLifecycle(old).void!);
      }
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
      const allowances = await tx.perDiemEntry.findMany({
        where: { companyId: a.companyId, settlementId: id },
      });
      if (status === SettlementStatus.APPROVED) {
        await tx.perDiemEntry.updateMany({
          where: { companyId: a.companyId, settlementId: id },
          data: { status: PerDiemStatus.SETTLED },
        });
      }
      if (
        status === SettlementStatus.APPROVED ||
        status === SettlementStatus.VOID
      ) {
        for (const entry of allowances)
          await this.audit.write(
            tx,
            a,
            'PerDiemEntry',
            entry.id,
            status === SettlementStatus.VOID
              ? 'SETTLEMENT_VOIDED'
              : PerDiemStatus.SETTLED,
            {
              oldValue: { status: entry.status, settlementId: id },
              newValue: {
                status:
                  status === SettlementStatus.VOID
                    ? PerDiemStatus.APPROVED
                    : PerDiemStatus.SETTLED,
                settlementId: status === SettlementStatus.VOID ? null : id,
              },
            },
          );
      }
      if (status === SettlementStatus.VOID) {
        invariant(
          allowances.every(
            (entry) =>
              entry.status === PerDiemStatus.SETTLED && !entry.deletedAt,
          ),
          ErrorCode.COMPENSATION_STATE_CHANGED,
          'A per diem source no longer matches this approved settlement. Resolve the source before voiding.',
        );
        const adjustmentIds = old.settlementLineItem_settlement.flatMap(
          (line) =>
            line.expenseAdjustmentId ? [line.expenseAdjustmentId] : [],
        );
        const locked = await tx.driverExpenseAdjustment.count({
          where: {
            companyId: a.companyId,
            id: { in: adjustmentIds },
            status: { not: AdjustmentStatus.PENDING },
          },
        });
        invariant(
          !locked,
          ErrorCode.SETTLEMENT_PAYMENT_REVERSAL_REQUIRED,
          'A compensation source has already been paid. A payment correction workflow is required.',
        );
        await tx.perDiemEntry.updateMany({
          where: {
            companyId: a.companyId,
            settlementId: id,
            status: PerDiemStatus.SETTLED,
            deletedAt: null,
          },
          data: { settlementId: null, status: PerDiemStatus.APPROVED },
        });
      }
      const result = await tx.driverSettlement.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: {
          status,
          paidDate,
          ...(status === SettlementStatus.VOID
            ? {
                voidedAt: new Date(),
                voidedByUserId: a.id,
                voidReason: reason,
                statusBeforeVoid: old.status,
              }
            : {}),
        },
      });
      await this.audit.write(
        tx,
        a,
        'DriverSettlement',
        id,
        status === SettlementStatus.VOID ? 'SETTLEMENT_VOIDED' : status,
        {
          oldValue: { status: old.status },
          newValue: { status, ...(reason ? { reason } : {}) },
        },
      );
      return result;
    });
  }
  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const row = found(
        await tx.driverSettlement.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: settlementLifecycleInclude,
        }),
        'Settlement',
      );
      const policy = settlementLifecycle(row);
      invariant(
        policy.delete,
        ErrorCode.INVALID_STATE,
        'Only unpaid draft settlements can be deleted.',
      );
      assertEligible(policy.delete);
      const sources = await tx.perDiemEntry.findMany({
        where: { companyId: a.companyId, settlementId: id },
      });
      await tx.perDiemEntry.updateMany({
        where: { companyId: a.companyId, settlementId: id },
        data: { settlementId: null },
      });
      // Retained line items become historical; reservation queries exclude deleted drafts.
      const result = await tx.driverSettlement.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { deletedAt: new Date(), deletedByUserId: a.id },
      });
      await this.audit.write(
        tx,
        a,
        'DriverSettlement',
        id,
        'SETTLEMENT_DELETED',
        {
          oldValue: { status: row.status },
          newValue: { releasedPerDiems: sources.length },
        },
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
