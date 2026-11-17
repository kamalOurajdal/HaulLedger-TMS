import { recordSorts, tableSort } from '../../common/query/table-sorting.js';
import { assertEligible } from '../../common/domain/lifecycle.js';
import {
  driverLifecycle,
  driverLifecycleInclude,
} from './drivers.lifecycle.js';
import { AuditService } from '../../database/audit.service.js';
import { Inject, Injectable } from '@nestjs/common';
import { payTerms, salaryPeriods, salaryPolicyDates } from './driver-pay.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { percentOf } from '../../common/domain/money.js';
import { pageArgs, paged, PageQuery } from '../../common/dto/query.dto.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  readDetail,
  readPage,
  type RecordRow,
} from '../../common/query/read-model.js';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { PerDiemPolicyService } from '../per-diems/per-diem-policy.service.js';
import { ProfitabilityService } from '../profitability/profitability.service.js';
import { SettlementStatus } from '../settlements/settlements.enums.js';
import { TripStatus } from '../trips/trips.enums.js';
import { activeTrip } from '../trips/trips.includes.js';
import { assertAssetStatus } from './asset-status.js';
import { driverReadOptions, driverWhere } from './drivers.read-model.js';
import { fleetFinancials } from './fleet-financials.js';
import { CreateDriverDto, UpdateDriverDto } from './fleet.dto.js';
import { DriverStatus, PayMethod } from './fleet.enums.js';
@Injectable()
export class DriversService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(ProfitabilityService)
    private readonly profits: ProfitabilityService,
    @Inject(PerDiemPolicyService)
    private readonly policies: PerDiemPolicyService,
  ) {}
  async driver(a: Actor, id: string) {
    const driver = found(
      await this.db.driver.findFirst({
        where: { companyId: a.companyId, id, deletedAt: null },
        include: { perDiemConfig: true },
      }),
      'Driver',
    );
    const currentTrip = await this.db.trip.findFirst({
      where: {
        companyId: a.companyId,
        driverId: id,
        status: {
          in: [
            TripStatus.PLANNED,
            TripStatus.DISPATCHED,
            TripStatus.IN_PROGRESS,
          ],
        },
      },
      include: { truck: true, trailer: true },
    });
    return { ...driver, currentTrip };
  }
  async createDriver(a: Actor, d: CreateDriverDto) {
    return this.db.transaction(async (tx) => {
      await this.validateDriver(a, d, tx);
      const { perDiemConfig, ...data } = d;
      const row = await tx.driver.create({
        data: { ...data, ...this.normalizePay(data), companyId: a.companyId },
      });
      await tx.driverPayPolicy.create({
        data: {
          companyId: a.companyId,
          driverId: row.id,
          effectiveAt: new Date(row.createdAt.toISOString().slice(0, 10)),
          ...payTerms(row),
          ...(await salaryPolicyDates(
            tx,
            a.companyId,
            row.id,
            payTerms(row),
            row.createdAt,
          )),
        },
      });
      await this.audit.write(tx, a, 'Driver', row.id, 'CREATE', {
        newValue: { ...payTerms(row), rate: row.defaultPayRate.toString() },
      });
      if (perDiemConfig)
        await this.policies.saveDriverConfig(a, row.id, perDiemConfig, tx);
      return row;
    });
  }
  updateDriver(a: Actor, id: string, d: UpdateDriverDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.driver.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
        }),
        'Driver',
      );
      const nextPay = this.normalizePay({
        defaultPayMethod: d.defaultPayMethod ?? old.defaultPayMethod,
        flatRateUnit: d.flatRateUnit ?? old.flatRateUnit ?? undefined,
        salaryPeriod: d.salaryPeriod ?? old.salaryPeriod ?? undefined,
      });
      await this.validateDriver(
        a,
        {
          ...d,
          defaultPayMethod: d.defaultPayMethod ?? old.defaultPayMethod,
          defaultPayRate: d.defaultPayRate ?? old.defaultPayRate.toString(),
          salaryPeriod: nextPay.salaryPeriod ?? undefined,
        },
        tx,
      );
      if (d.status && d.status !== DriverStatus.ACTIVE)
        await assertAssetStatus(tx, a, 'driverId', id, d.status);
      const { perDiemConfig, ...data } = d;
      if (perDiemConfig)
        await this.policies.saveDriverConfig(a, id, perDiemConfig, tx);
      const saved = await tx.driver.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { ...data, ...nextPay },
      });
      if (JSON.stringify(payTerms(old)) !== JSON.stringify(payTerms(saved))) {
        const effectiveAt = new Date();
        const salaryDates = await salaryPolicyDates(
          tx,
          a.companyId,
          id,
          payTerms(saved),
          effectiveAt,
        );
        await tx.driverPayPolicy.create({
          data: {
            companyId: a.companyId,
            driverId: id,
            effectiveAt,
            ...payTerms(saved),
            ...salaryDates,
          },
        });
        await this.audit.write(tx, a, 'Driver', id, 'PAY_POLICY_CHANGED', {
          oldValue: { ...payTerms(old), rate: old.defaultPayRate.toString() },
          newValue: {
            ...payTerms(saved),
            rate: saved.defaultPayRate.toString(),
            effectiveAt: effectiveAt.toISOString(),
            salaryEffectiveAt: salaryDates.salaryEffectiveAt.toISOString(),
            salaryAnchor: salaryDates.salaryAnchor?.toISOString() ?? null,
          },
        });
      }
      if (d.status && d.status !== old.status)
        await this.audit.write(
          tx,
          a,
          'Driver',
          id,
          d.status === DriverStatus.ACTIVE
            ? 'DRIVER_ACTIVATED'
            : 'DRIVER_DEACTIVATED',
          {
            oldValue: { status: old.status },
            newValue: { status: saved.status },
          },
        );
      return saved;
    });
  }
  private normalizePay(
    d: Pick<
      UpdateDriverDto,
      'defaultPayMethod' | 'flatRateUnit' | 'salaryPeriod'
    >,
  ) {
    return {
      flatRateUnit:
        d.defaultPayMethod === PayMethod.FLAT_RATE
          ? (d.flatRateUnit ?? ('PER_LOAD' as const))
          : null,
      salaryPeriod:
        d.defaultPayMethod === PayMethod.SALARY
          ? (d.salaryPeriod ?? null)
          : null,
    };
  }
  private async validateDriver(
    a: Actor,
    d: UpdateDriverDto,
    tx: Transaction = this.db,
  ) {
    if (d.defaultPayMethod === PayMethod.SALARY)
      invariant(
        d.salaryPeriod && salaryPeriods.includes(d.salaryPeriod),
        ErrorCode.VALIDATION_ERROR,
        'Choose a supported salary period.',
        422,
      );
    if (d.defaultReimbursementPercent)
      percentOf(1, d.defaultReimbursementPercent);
    if (d.defaultDeductionPercent) percentOf(1, d.defaultDeductionPercent);
    if (d.defaultPayMethod === PayMethod.PERCENTAGE && d.defaultPayRate)
      percentOf(1, d.defaultPayRate);
    if (d.userId)
      found(
        await tx.user.findFirst({
          where: { id: d.userId, companyId: a.companyId },
        }),
        'User',
      );
  }
  async driverTrips(a: Actor, id: string, q: PageQuery) {
    await this.driver(a, id);
    const where = { companyId: a.companyId, driverId: id };
    const [rows, total] = await Promise.all([
      this.db.trip.findMany({
        where,
        ...pageArgs(q),
        ...tableSort(recordSorts, q.sortBy, q.sortOrder),
      }),
      this.db.trip.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async driverSettlements(a: Actor, id: string, q: PageQuery) {
    await this.driver(a, id);
    const where = { companyId: a.companyId, driverId: id };
    const [rows, total] = await Promise.all([
      this.db.driverSettlement.findMany({
        where,
        ...pageArgs(q),
        ...tableSort(recordSorts, q.sortBy, q.sortOrder),
      }),
      this.db.driverSettlement.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async driverExpenses(a: Actor, id: string, q: PageQuery) {
    await this.driver(a, id);
    const where = { companyId: a.companyId, driverId: id, deletedAt: null };
    const [rows, total] = await Promise.all([
      this.db.expense.findMany({
        where,
        ...pageArgs(q),
        ...tableSort(recordSorts, q.sortBy, q.sortOrder),
      }),
      this.db.expense.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async driverPerDiems(a: Actor, id: string, q: PageQuery) {
    await this.driver(a, id);
    const where = { companyId: a.companyId, driverId: id };
    const [rows, total] = await Promise.all([
      this.db.perDiemEntry.findMany({
        where,
        ...pageArgs(q),
        ...tableSort(recordSorts, q.sortBy, q.sortOrder),
      }),
      this.db.perDiemEntry.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const row = found(
        await tx.driver.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: driverLifecycleInclude,
        }),
        'Driver',
      );
      assertEligible(driverLifecycle(row).delete);
      const saved = await tx.driver.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { deletedAt: new Date(), deletedByUserId: a.id },
      });
      await this.audit.write(tx, a, 'Driver', id, 'DRIVER_DELETED');
      return saved;
    });
  }

  list(a: Actor, q: ListQuery) {
    return readPage(this.db.driver, driverWhere(a, q), q, {
      ...driverReadOptions,
      financialKey: 'driver',
      financials: (rows: RecordRow[]) => this.financials(a, rows, q),
    });
  }
  detail(a: Actor, id: string) {
    return readDetail(
      this.db.driver,
      { ...driverWhere(a, new ListQuery()), id },
      {
        ...driverReadOptions,
        financialKey: 'driver',
        financials: (rows: RecordRow[]) => this.financials(a, rows),
      },
    );
  }
  private financials(a: Actor, rows: RecordRow[], q = new ListQuery()) {
    return fleetFinancials(this.db, this.profits, a, 'drivers', rows, q);
  }
  async stats(a: Actor, q: ListQuery) {
    const where = driverWhere(a, q),
      delegate = this.db.driver;

    const [rows, company, pendingSettlements] = await Promise.all([
      delegate.findMany({
        where,
        select: {
          status: true,
          cdlExpiration: true,
          medicalCardExpiration: true,
          trip_driver: { where: activeTrip, take: 1, select: { id: true } },
        },
      }),
      this.db.company.findUniqueOrThrow({
        where: { id: a.companyId },
        select: { complianceWarningDays: true },
      }),
      this.db.driverSettlement.count({
        where: {
          companyId: a.companyId,
          status: { in: [SettlementStatus.DRAFT, SettlementStatus.APPROVED] },
          driver: where,
        },
      }),
    ]);
    const today = Date.parse(new Date().toISOString().slice(0, 10));
    return {
      activeCount: rows.filter((r) => r.status === DriverStatus.ACTIVE).length,
      onTripCount: rows.filter((r) => r.trip_driver.length).length,
      availableCount: rows.filter(
        (r) => r.status === DriverStatus.ACTIVE && !r.trip_driver.length,
      ).length,
      attentionCount: rows.filter((r) =>
        [r.cdlExpiration, r.medicalCardExpiration].some(
          (date) =>
            !date ||
            Math.round((new Date(date).getTime() - today) / 86400000) <=
              company.complianceWarningDays,
        ),
      ).length,
      pendingSettlements,
    };
  }
}
