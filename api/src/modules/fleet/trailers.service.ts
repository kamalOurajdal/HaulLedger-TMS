import { Inject, Injectable } from '@nestjs/common';
import { found } from '../../common/domain/domain-error.js';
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
import { CreateTrailerDto, UpdateTrailerDto } from './fleet.dto.js';
import { AssetStatus } from './fleet.enums.js';
import { trailerReadOptions, trailerWhere } from './trailers.read-model.js';
@Injectable()
export class TrailersService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(ProfitabilityService)
    private readonly profits: ProfitabilityService,
  ) {}
  async trailer(a: Actor, id: string) {
    return found(
      await this.db.trailer.findFirst({
        where: { companyId: a.companyId, id },
      }),
      'Trailer',
    );
  }
  createTrailer(a: Actor, d: CreateTrailerDto) {
    return this.db.trailer.create({ data: { ...d, companyId: a.companyId } });
  }
  updateTrailer(a: Actor, id: string, d: UpdateTrailerDto) {
    return this.db.transaction(async (tx) => {
      found(
        await tx.trailer.findFirst({ where: { companyId: a.companyId, id } }),
        'Trailer',
      );
      await assertAssetStatus(tx, a, 'trailerId', id, d.status);
      return tx.trailer.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: d,
      });
    });
  }
  list(a: Actor, q: ListQuery) {
    return readPage(this.db.trailer, trailerWhere(a, q), q, {
      ...trailerReadOptions,
      financials: (rows: RecordRow[]) => this.financials(a, rows, q),
    });
  }
  detail(a: Actor, id: string) {
    return readDetail(
      this.db.trailer,
      { ...trailerWhere(a, new ListQuery()), id },
      {
        ...trailerReadOptions,
        financials: (rows: RecordRow[]) => this.financials(a, rows),
      },
    );
  }
  private financials(a: Actor, rows: RecordRow[], q = new ListQuery()) {
    return fleetFinancials(this.db, this.profits, a, 'trailers', rows, q);
  }
  async stats(a: Actor, q: ListQuery) {
    const where = trailerWhere(a, q),
      delegate = this.db.trailer;

    const rows = await delegate.findMany({
      where,
      select: {
        id: true,
        status: true,
        inspectionExpiration: true,
      },
    });
    const financials = await this.financials(a, rows, q);
    const margin = Number(
      sum(
        rows.map(
          (row) =>
            (financials['trailer' + ':' + row.id] as RecordRow)?.margin ?? 0,
        ),
      ),
    );
    return {
      total: rows.length,
      margin,
      assigned: rows.filter((r) => r.status === AssetStatus.IN_TRANSIT).length,
      inspectionsDue: rows.filter(
        (r) =>
          r.inspectionExpiration &&
          new Date(r.inspectionExpiration).getTime() <= Date.now(),
      ).length,
    };
  }
}
