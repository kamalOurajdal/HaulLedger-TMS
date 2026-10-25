import {
  Module,
  Injectable,
  Inject,
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  PartialType,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Min, Max } from 'class-validator';
import {
  Id,
  Text,
  DateInput,
  DecimalInput,
  Choice,
} from '../../common/dto/fields.js';
import { MileageSource } from '../../generated/prisma/enums.js';
import {
  PrismaService,
  type Transaction,
} from '../../database/prisma.service.js';
import { validateReferences } from '../../database/references.js';
import {
  CurrentUser,
  AreaAccess,
} from '../../common/decorators/current-user.js';
import { found, invariant } from '../../common/domain/domain-error.js';
import { decimal } from '../../common/domain/money.js';
import {
  PageQuery,
  pageArgs,
  paged,
  dateRange,
} from '../../common/dto/query.dto.js';
import type { Actor } from '../auth/actor.js';
import { aggregateIfta, selectJurisdictionMileage } from './ifta.domain.js';
export class QuarterQuery {
  @ApiPropertyOptional({ default: new Date().getUTCFullYear() })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2200)
  year = new Date().getUTCFullYear();
  @ApiPropertyOptional({ minimum: 1, maximum: 4 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4)
  quarter = Math.floor(new Date().getUTCMonth() / 3) + 1;
}
export class QuarterPageQuery extends QuarterQuery {
  @ApiPropertyOptional({ default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;
  @ApiPropertyOptional({ default: 25 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 25;
}
export class CreateJurisdictionMileageDto {
  @Id(true) tripId: string;
  @Id(true) truckId: string;
  @DateInput() date: Date;
  @Text(true, 2) jurisdiction: string;
  @DecimalInput() totalMiles: string;
  @DecimalInput() taxableMiles: string;
  @Choice(MileageSource) source?: MileageSource;
}
export class UpdateJurisdictionMileageDto extends PartialType(
  CreateJurisdictionMileageDto,
  { skipNullProperties: false },
) {}
@Injectable()
export class IftaService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  private async aggregate(db: Transaction, a: Actor, q: QuarterQuery) {
    const start = new Date(Date.UTC(q.year, (q.quarter - 1) * 3, 1));
    const end = new Date(Date.UTC(q.year, q.quarter * 3, 1));
    const [mileage, fuel] = await Promise.all([
      db.tripJurisdictionMileage.findMany({
        where: { companyId: a.companyId, date: { gte: start, lt: end } },
      }),
      db.fuelTransaction.findMany({
        where: {
          companyId: a.companyId,
          deletedAt: null,
          date: { gte: start, lt: end },
          fuelType: 'DIESEL',
        },
      }),
    ]);
    return {
      year: q.year,
      quarter: q.quarter,
      ...aggregateIfta(selectJurisdictionMileage(mileage), fuel),
    };
  }
  summary(a: Actor, q: QuarterQuery) {
    return this.db.transaction((tx) => this.aggregate(tx, a, q));
  }
  async exceptions(a: Actor, q: QuarterPageQuery) {
    const date = {
      gte: new Date(Date.UTC(q.year, (q.quarter - 1) * 3, 1)),
      lt: new Date(Date.UTC(q.year, q.quarter * 3, 1)),
    };
    const fuelWhere = {
      companyId: a.companyId,
      deletedAt: null,
      date,
      fuelType: 'DIESEL' as const,
      state: null,
    };
    const tripWhere = {
      companyId: a.companyId,
      startDate: date,
      status: 'COMPLETED' as const,
      tripJurisdictionMileage_trip: { none: {} },
    };
    const [fuelCount, tripCount] = await Promise.all([
      this.db.fuelTransaction.count({ where: fuelWhere }),
      this.db.trip.count({ where: tripWhere }),
    ]);
    const offset = (q.page - 1) * q.pageSize;
    const fuel =
      offset < fuelCount
        ? await this.db.fuelTransaction.findMany({
            where: fuelWhere,
            skip: offset,
            take: q.pageSize,
            orderBy: { createdAt: 'desc' },
            select: { id: true, city: true, date: true },
          })
        : [];
    const remaining = q.pageSize - fuel.length;
    const trips = remaining
      ? await this.db.trip.findMany({
          where: tripWhere,
          skip: Math.max(0, offset - fuelCount),
          take: remaining,
          orderBy: { createdAt: 'desc' },
          select: { id: true, tripNumber: true },
        })
      : [];
    return {
      data: [
        ...fuel.map((f) => ({
          id: f.id,
          type: 'Fuel transaction without state',
          detail: [f.city, f.date.toISOString().slice(0, 10)]
            .filter(Boolean)
            .join(' · '),
          route: '/fuel/' + f.id,
        })),
        ...trips.map((t) => ({
          id: t.id,
          type: 'Completed trip without mileage breakdown',
          detail: t.tripNumber,
          route: '/trips/' + t.id,
        })),
      ],
      meta: {
        page: q.page,
        pageSize: q.pageSize,
        total: fuelCount + tripCount,
        totalPages: Math.ceil((fuelCount + tripCount) / q.pageSize),
      },
    };
  }
  prepare(a: Actor, q: QuarterQuery) {
    return this.db.transaction(async (tx) => {
      const summary = await this.aggregate(tx, a, q);
      const quarter = await tx.iftaQuarter.upsert({
        where: {
          companyId_year_quarter: {
            companyId: a.companyId,
            year: q.year,
            quarter: q.quarter,
          },
        },
        create: {
          companyId: a.companyId,
          year: q.year,
          quarter: q.quarter,
          preparedAt: new Date(),
        },
        update: { preparedAt: new Date() },
      });
      await tx.iftaJurisdictionSummary.deleteMany({
        where: { companyId: a.companyId, quarterId: quarter.id },
      });
      if (summary.jurisdictions.length)
        await tx.iftaJurisdictionSummary.createMany({
          data: summary.jurisdictions.map((row) => ({
            ...row,
            companyId: a.companyId,
            quarterId: quarter.id,
          })),
        });
      return { ...summary, preparedAt: quarter.preparedAt };
    });
  }
  async mileage(a: Actor, q: PageQuery) {
    const where = {
      companyId: a.companyId,
      tripId: q.tripId,
      truckId: q.truckId,
      date: dateRange(q),
    };
    const [rows, total] = await Promise.all([
      this.db.tripJurisdictionMileage.findMany({ where, ...pageArgs(q) }),
      this.db.tripJurisdictionMileage.count({ where }),
    ]);
    return paged(rows, total, q);
  }
  createMileage(a: Actor, d: CreateJurisdictionMileageDto) {
    return this.db.transaction(async (tx) => {
      this.validate(d);
      await validateReferences(tx, a.companyId, d);
      return tx.tripJurisdictionMileage.create({
        data: {
          ...d,
          jurisdiction: d.jurisdiction.toUpperCase(),
          companyId: a.companyId,
        },
      });
    });
  }
  updateMileage(a: Actor, id: string, d: UpdateJurisdictionMileageDto) {
    return this.db.transaction(async (tx) => {
      const old = found(
        await tx.tripJurisdictionMileage.findFirst({
          where: { companyId: a.companyId, id },
        }),
        'Jurisdiction mileage',
      );
      const next = {
        ...old,
        ...d,
        totalMiles: d.totalMiles ?? old.totalMiles.toString(),
        taxableMiles: d.taxableMiles ?? old.taxableMiles.toString(),
      };
      this.validate(next);
      await validateReferences(tx, a.companyId, next);
      return tx.tripJurisdictionMileage.update({
        where: { companyId_id: { companyId: a.companyId, id } },
        data: { ...d, jurisdiction: d.jurisdiction?.toUpperCase() },
      });
    });
  }
  private validate(d: {
    totalMiles: string;
    taxableMiles: string;
    jurisdiction: string;
  }) {
    invariant(
      decimal(d.taxableMiles).lte(d.totalMiles),
      'VALIDATION_ERROR',
      'Taxable miles cannot exceed total miles.',
      422,
    );
    invariant(
      /^[A-Za-z]{2}$/.test(d.jurisdiction),
      'VALIDATION_ERROR',
      'Use a two-letter state or province code.',
      422,
    );
  }
}
@ApiTags('ifta')
@ApiBearerAuth()
@AreaAccess('reports')
@Controller('ifta')
class IftaController {
  constructor(@Inject(IftaService) private readonly service: IftaService) {}
  @Get('exceptions') exceptions(
    @CurrentUser() a: Actor,
    @Query() q: QuarterPageQuery,
  ) {
    return this.service.exceptions(a, q);
  }
  @Get('summary') summary(@CurrentUser() a: Actor, @Query() q: QuarterQuery) {
    return this.service.summary(a, q);
  }
  @Post('prepare') prepare(@CurrentUser() a: Actor, @Body() q: QuarterQuery) {
    return this.service.prepare(a, q);
  }
  @Get('mileage') mileage(@CurrentUser() a: Actor, @Query() q: PageQuery) {
    return this.service.mileage(a, q);
  }
  @Post('mileage') createMileage(
    @CurrentUser() a: Actor,
    @Body() d: CreateJurisdictionMileageDto,
  ) {
    return this.service.createMileage(a, d);
  }
  @Patch('mileage/:id') updateMileage(
    @CurrentUser() a: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: UpdateJurisdictionMileageDto,
  ) {
    return this.service.updateMileage(a, id, d);
  }
}
@Module({
  controllers: [IftaController],
  providers: [IftaService],
  exports: [IftaService],
})
export class IftaModule {}
