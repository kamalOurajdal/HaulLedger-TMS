import { PerDiemPolicyService } from '../per-diems/per-diem-policy.service.js';
import { Injectable, Inject } from '@nestjs/common';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { percentOf } from '../../common/domain/money.js';
import { pageArgs, paged, PageQuery } from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
import {
  CreateTruckDto,
  UpdateTruckDto,
  CreateTrailerDto,
  UpdateTrailerDto,
  CreateDriverDto,
  UpdateDriverDto,
  AssetQuery,
  DriverQuery,
} from './fleet.dto.js';
@Injectable()
export class FleetService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService, @Inject(PerDiemPolicyService) private readonly policies: PerDiemPolicyService) {}
  async trucks(a: Actor, q: AssetQuery) {
    const where = {
      companyId: a.companyId,
      status: q.status,
      unitNumber: q.search
        ? { contains: q.search, mode: 'insensitive' as const }
        : undefined,
    };
    const [rows, total] = await Promise.all([
      this.db.truck.findMany({ where, ...pageArgs(q) }),
      this.db.truck.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async trailers(a: Actor, q: AssetQuery) {
    const where = {
      companyId: a.companyId,
      status: q.status,
      unitNumber: q.search
        ? { contains: q.search, mode: 'insensitive' as const }
        : undefined,
    };
    const [rows, total] = await Promise.all([
      this.db.trailer.findMany({ where, ...pageArgs(q) }),
      this.db.trailer.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async drivers(a: Actor, q: DriverQuery) {
    const where = {
      companyId: a.companyId,
      status: q.status,
      OR: q.search
        ? [
            { firstName: { contains: q.search, mode: 'insensitive' as const } },
            { lastName: { contains: q.search, mode: 'insensitive' as const } },
          ]
        : undefined,
    };
    const [rows, total] = await Promise.all([
      this.db.driver.findMany({ where, ...pageArgs(q), include: { perDiemConfig: true } }),
      this.db.driver.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async truck(a: Actor, id: string) {
    return found(
      await this.db.truck.findFirst({ where: { companyId: a.companyId, id } }),
      'Truck',
    );
  }
  async trailer(a: Actor, id: string) {
    return found(
      await this.db.trailer.findFirst({
        where: { companyId: a.companyId, id },
      }),
      'Trailer',
    );
  }
  async driver(a: Actor, id: string) {
    const driver = found(
      await this.db.driver.findFirst({ where: { companyId: a.companyId, id }, include: { perDiemConfig: true } }),
      'Driver',
    );
    const currentTrip = await this.db.trip.findFirst({
      where: {
        companyId: a.companyId,
        driverId: id,
        status: { in: ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'] },
      },
      include: { truck: true, trailer: true },
    });
    return { ...driver, currentTrip };
  }
  createTruck(a: Actor, d: CreateTruckDto) {
    return this.db.truck.create({ data: { ...d, companyId: a.companyId } });
  }
  createTrailer(a: Actor, d: CreateTrailerDto) {
    return this.db.trailer.create({ data: { ...d, companyId: a.companyId } });
  }
  async createDriver(a: Actor, d: CreateDriverDto) {
    return this.db.transaction(async (tx) => {
      await this.validateDriver(a, d, tx);
      const { perDiemConfig, ...data } = d;
      const row = await tx.driver.create({ data: { ...data, companyId: a.companyId } });
      if (perDiemConfig) await this.policies.saveDriverConfig(a, row.id, perDiemConfig, tx);
      return row;
    });
  }
  updateTruck(a: Actor, id: string, d: UpdateTruckDto) {
    return this.db.transaction(async (tx) => {
      found(
        await tx.truck.findFirst({ where: { companyId: a.companyId, id } }),
        'Truck',
      );
      await this.assetStatus(tx, a, 'truckId', id, d.status);
      return tx.truck.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: d,
      });
    });
  }
  updateTrailer(a: Actor, id: string, d: UpdateTrailerDto) {
    return this.db.transaction(async (tx) => {
      found(
        await tx.trailer.findFirst({ where: { companyId: a.companyId, id } }),
        'Trailer',
      );
      await this.assetStatus(tx, a, 'trailerId', id, d.status);
      return tx.trailer.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: d,
      });
    });
  }
  updateDriver(a: Actor, id: string, d: UpdateDriverDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.driver.findFirst({ where: { companyId: a.companyId, id } }),
        'Driver',
      );
      await this.validateDriver(
        a,
        {
          ...d,
          defaultPayMethod: d.defaultPayMethod ?? old.defaultPayMethod,
          defaultPayRate: d.defaultPayRate ?? old.defaultPayRate.toString(),
        },
        tx,
      );
      if (d.status && d.status !== 'ACTIVE')
        await this.assetStatus(tx, a, 'driverId', id, d.status);
      const { perDiemConfig, ...data } = d;
      if (perDiemConfig) await this.policies.saveDriverConfig(a, id, perDiemConfig, tx);
      return tx.driver.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data,
      });
    });
  }
  private async validateDriver(
    a: Actor,
    d: UpdateDriverDto,
    tx: Transaction = this.db,
  ) {
    if (d.defaultReimbursementPercent)
      percentOf(1, d.defaultReimbursementPercent);
    if (d.defaultDeductionPercent) percentOf(1, d.defaultDeductionPercent);
    if (d.defaultPayMethod === 'PERCENTAGE' && d.defaultPayRate)
      percentOf(1, d.defaultPayRate);
    if (d.userId)
      found(
        await tx.user.findFirst({
          where: { id: d.userId, companyId: a.companyId },
        }),
        'User',
      );
  }
  private async assetStatus(
    tx: Transaction,
    a: Actor,
    key: 'truckId' | 'trailerId' | 'driverId',
    id: string,
    status?: string,
  ) {
    if (!status) return;
    const trip = await tx.trip.findFirst({
      where: {
        companyId: a.companyId,
        [key]: id,
        status: { in: ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'] },
      },
    });
    invariant(
      !trip,
      'ACTIVE_ASSIGNMENT',
      'Change the active trip before changing asset availability.',
    );
  }
  async driverTrips(a: Actor, id: string, q: PageQuery) {
    await this.driver(a, id);
    const where = { companyId: a.companyId, driverId: id };
    const [rows, total] = await Promise.all([
      this.db.trip.findMany({ where, ...pageArgs(q) }),
      this.db.trip.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async driverSettlements(a: Actor, id: string, q: PageQuery) {
    await this.driver(a, id);
    const where = { companyId: a.companyId, driverId: id };
    const [rows, total] = await Promise.all([
      this.db.driverSettlement.findMany({ where, ...pageArgs(q) }),
      this.db.driverSettlement.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async driverExpenses(a: Actor, id: string, q: PageQuery) {
    await this.driver(a, id);
    const where = { companyId: a.companyId, driverId: id, deletedAt: null };
    const [rows, total] = await Promise.all([
      this.db.expense.findMany({ where, ...pageArgs(q) }),
      this.db.expense.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  async driverPerDiems(a: Actor, id: string, q: PageQuery) {
    await this.driver(a, id);
    const where = { companyId: a.companyId, driverId: id };
    const [rows, total] = await Promise.all([
      this.db.perDiemEntry.findMany({ where, ...pageArgs(q) }),
      this.db.perDiemEntry.count({ where }),
    ]);
    return paged(rows, total, q);
  }
}
