import { minimumTruckOdometer } from './truck-mileage.js';
import { ErrorCode } from '../../common/domain/error-code.js';
import { assertEligible } from '../../common/domain/lifecycle.js';
import { truckLifecycle, truckLifecycleInclude } from './trucks.lifecycle.js';
import { AuditService } from '../../database/audit.service.js';
import { Inject, Injectable } from '@nestjs/common';
import { found, invariant } from '../../common/domain/domain-error.js';
import { sum } from '../../common/domain/money.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import {
  readDetail,
  readPage,
  type RecordRow,
} from '../../common/query/read-model.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { ProfitabilityService } from '../profitability/profitability.service.js';
import { assertAssetStatus } from './asset-status.js';
import { fleetFinancials } from './fleet-financials.js';
import { CreateTruckDto, UpdateTruckDto } from './fleet.dto.js';
import { AssetStatus } from './fleet.enums.js';
import { truckReadOptions, truckWhere } from './trucks.read-model.js';
@Injectable()
export class TrucksService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(ProfitabilityService)
    private readonly profits: ProfitabilityService,
  ) {}
  async truck(a: Actor, id: string) {
    return found(
      await this.db.truck.findFirst({
        where: { companyId: a.companyId, id, deletedAt: null },
      }),
      'Truck',
    );
  }
  createTruck(a: Actor, d: CreateTruckDto) {
    return this.db.truck.create({ data: { ...d, companyId: a.companyId } });
  }
  updateTruck(a: Actor, id: string, d: UpdateTruckDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.truck.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
        }),
        'Truck',
      );
      if (d.currentOdometer !== undefined) {
        const minimum = await minimumTruckOdometer(tx, a.companyId, id);
        invariant(
          !minimum || minimum.lte(d.currentOdometer),
          ErrorCode.INVALID_ODOMETER,
          `This odometer is too low. A trip, fuel purchase, or maintenance record for this truck already shows ${minimum?.toString()} miles. Enter at least that mileage, or correct that record first.`,
          422,
        );
      }
      await assertAssetStatus(
        tx,
        a,
        'truckId',
        id,
        d.status === old.status ? undefined : d.status,
      );
      const saved = await tx.truck.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: d,
      });
      if (
        d.currentOdometer !== undefined &&
        old.currentOdometer?.toString() !== saved.currentOdometer?.toString()
      )
        await this.audit.write(tx, a, 'Truck', id, 'ODOMETER_CORRECTED', {
          oldValue: {
            currentOdometer: old.currentOdometer?.toString() ?? null,
          },
          newValue: {
            currentOdometer: saved.currentOdometer?.toString() ?? null,
          },
        });
      if (d.status && d.status !== old.status)
        await this.audit.write(
          tx,
          a,
          'Truck',
          id,
          d.status === AssetStatus.AVAILABLE
            ? 'TRUCK_ACTIVATED'
            : 'TRUCK_DEACTIVATED',
          {
            oldValue: { status: old.status },
            newValue: { status: saved.status },
          },
        );
      return saved;
    });
  }
  remove(a: Actor, id: string) {
    return this.db.transaction(async (tx) => {
      const row = found(
        await tx.truck.findFirst({
          where: { companyId: a.companyId, id, deletedAt: null },
          include: truckLifecycleInclude,
        }),
        'Truck',
      );
      assertEligible(truckLifecycle(row).delete);
      const saved = await tx.truck.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { deletedAt: new Date(), deletedByUserId: a.id },
      });
      await this.audit.write(tx, a, 'Truck', id, 'TRUCK_DELETED');
      return saved;
    });
  }

  list(a: Actor, q: ListQuery) {
    return readPage(this.db.truck, truckWhere(a, q), q, {
      ...truckReadOptions,
      financialKey: 'truck',
      financials: (rows: RecordRow[]) => this.financials(a, rows, q),
    });
  }
  detail(a: Actor, id: string) {
    return readDetail(
      this.db.truck,
      { ...truckWhere(a, new ListQuery()), id },
      {
        ...truckReadOptions,
        financialKey: 'truck',
        financials: (rows: RecordRow[]) => this.financials(a, rows),
      },
    );
  }
  private financials(a: Actor, rows: RecordRow[], q = new ListQuery()) {
    return fleetFinancials(this.db, this.profits, a, 'trucks', rows, q);
  }
  async stats(a: Actor, q: ListQuery) {
    const where = truckWhere(a, q),
      delegate = this.db.truck;

    const rows = await delegate.findMany({
      where,
      select: {
        id: true,
        status: true,
      },
    });
    const financials = await this.financials(a, rows, q);
    const margin = Number(
      sum(
        rows.map(
          (row) =>
            (financials['truck' + ':' + row.id] as RecordRow)?.margin ?? 0,
        ),
      ),
    );

    const miles = sum(
      rows.map(
        (row) => (financials['truck:' + row.id] as RecordRow)?.mpgMiles ?? 0,
      ),
    );
    const gallons = sum(
      rows.map(
        (row) =>
          (financials['truck:' + row.id] as RecordRow)?.dieselGallons ?? 0,
      ),
    );
    return {
      total: rows.length,
      margin,
      onRoad: rows.filter((r) => r.status === AssetStatus.IN_TRANSIT).length,
      mpg: gallons.gt(0) && miles.gt(0) ? miles.div(gallons).toNumber() : null,
    };
  }
}
