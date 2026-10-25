import {
  Module,
  Injectable,
  Inject,
  Controller,
  Get,
  Param,
  Query,
  ParseUUIDPipe,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../database/prisma.service.js';
import { columnFilterWhere } from './column-filters.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  CurrentUser,
  AreaAccess,
} from '../../common/decorators/current-user.js';
import {
  PageQuery,
  pageArgs,
  paged,
  dateRange,
} from '../../common/dto/query.dto.js';
import { Text, Id } from '../../common/dto/fields.js';
import { found } from '../../common/domain/domain-error.js';
import { sum, decimal } from '../../common/domain/money.js';
import {
  invoiceStatusFilter,
  effectiveInvoiceStatus,
} from '../invoices/invoice-status.js';
import { ProfitabilityModule } from '../profitability/profitability.module.js';
import { ProfitabilityService } from '../profitability/profitability.service.js';
import type { Actor } from '../auth/actor.js';
import type { InvoiceStatus } from '../../generated/prisma/enums.js';

type RecordRow = Record<string, any>;
// This adapter is restricted to this fixed read-only registry. No model name, include, or tenant filter comes from the client.
type ReadDelegate = {
  findMany(args: RecordRow): Promise<RecordRow[]>;
  findFirst(args: RecordRow): Promise<RecordRow | null>;
  count(args: RecordRow): Promise<number>;
};
const activeTrip: Prisma.TripWhereInput = {
  status: { in: ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'] },
};
const tripAssets = { truck: true, trailer: true, driver: true };
const loadInclude = {
  customer: true,
  loadStop_load: { orderBy: { sequence: 'asc' } },
  tripLoad_load: {
    where: { status: { not: 'REMOVED' } },
    include: { trip: { include: tripAssets } },
  },
};
const loadNumber = { select: { id: true, loadNumber: true } };
const tripNumber = { select: { id: true, tripNumber: true } };
const expenseInclude = {
  category: true,
  vendor: true,
  truck: true,
  driver: true,
  load: { include: loadInclude },
  trip: {
    include: {
      tripLoad_trip: {
        where: { status: { not: 'REMOVED' as const } },
        include: { load: loadNumber },
      },
    },
  },
  expenseAllocation_expense: true,
  driverExpenseAdjustment_expense: true,
};
const invoiceInclude = {
  customer: true,
  invoiceLineItem_invoice: { include: { load: { include: loadInclude } } },
  paymentAllocation_invoice: {
    where: { payment: { deletedAt: null } },
    include: { payment: true },
  },
};
const tripInclude = {
  ...tripAssets,
  tripLoad_trip: {
    include: {
      load: {
        include: {
          customer: true,
          loadStop_load: { orderBy: { sequence: 'asc' } },
        },
      },
    },
  },
  tripStop_trip: { orderBy: { plannedSequence: 'asc' } },
  tripSegment_trip: { include: { tripSegmentLoad_tripSegment: true } },
};
const registry: Record<
  string,
  {
    model: string;
    search: string[];
    include?: RecordRow;
    fields?: string[];
    deleted?: boolean;
    date?: string;
    statuses?: string[];
  }
> = {
  loads: {
    model: 'load',
    search: ['loadNumber', 'customerLoadNumber', 'poNumber'],
    include: loadInclude,
    fields: ['customerId', 'tripId', 'truckId', 'driverId', 'trailerId'],
    deleted: true,
    statuses: [
      'DRAFT',
      'AVAILABLE',
      'DISPATCHED',
      'PICKED_UP',
      'IN_TRANSIT',
      'DELIVERED',
      'INVOICED',
      'PAID',
      'CANCELLED',
    ],
  },
  trips: {
    model: 'trip',
    search: ['tripNumber', 'startLocation', 'endLocation'],
    include: tripInclude,
    fields: ['truckId', 'driverId', 'trailerId'],
    statuses: [
      'PLANNED',
      'DISPATCHED',
      'IN_PROGRESS',
      'COMPLETED',
      'CANCELLED',
    ],
    date: 'startDate',
  },
  trucks: {
    model: 'truck',
    search: ['unitNumber', 'vin', 'plate'],
    include: {
      trip_truck: { where: activeTrip, take: 1, include: tripAssets },
    },
    statuses: ['AVAILABLE', 'IN_TRANSIT', 'MAINTENANCE', 'OUT_OF_SERVICE'],
  },
  trailers: {
    model: 'trailer',
    search: ['unitNumber', 'vin', 'plate'],
    include: {
      trip_trailer: { where: activeTrip, take: 1, include: tripAssets },
    },
    statuses: ['AVAILABLE', 'IN_TRANSIT', 'MAINTENANCE', 'OUT_OF_SERVICE'],
  },
  drivers: {
    model: 'driver',
    search: ['firstName', 'lastName', 'employeeNumber', 'email'],
    include: {
      perDiemConfig: true,
      trip_driver: { where: activeTrip, take: 1, include: tripAssets },
    },
    statuses: ['ACTIVE', 'INACTIVE', 'ON_LEAVE'],
  },
  customers: {
    model: 'customer',
    search: ['name', 'mcNumber', 'contactName', 'email'],
    statuses: ['ACTIVE', 'INACTIVE'],
  },
  vendors: {
    model: 'vendor',
    search: ['name', 'email'],
    statuses: ['ACTIVE', 'INACTIVE'],
  },
  expenses: {
    model: 'expense',
    search: ['description'],
    include: expenseInclude,
    fields: [
      'tripId',
      'truckId',
      'trailerId',
      'driverId',
      'loadId',
      'categoryId',
      'vendorId',
    ],
    deleted: true,
    date: 'date',
  },
  fuel: {
    model: 'fuelTransaction',
    search: ['city', 'state'],
    include: {
      truck: true,
      driver: true,
      vendor: true,
      trip: tripNumber,
      load: loadNumber,
      expense: { include: expenseInclude },
    },
    fields: ['tripId', 'truckId', 'driverId', 'loadId', 'vendorId'],
    deleted: true,
    date: 'date',
  },
  maintenance: {
    model: 'maintenanceRecord',
    search: ['serviceType', 'description'],
    include: {
      truck: true,
      trailer: true,
      vendor: true,
      expense: { include: expenseInclude },
    },
    fields: ['truckId', 'trailerId', 'vendorId'],
    deleted: true,
    date: 'serviceDate',
  },
  'maintenance-schedules': {
    model: 'maintenanceSchedule',
    search: ['serviceType'],
    include: { truck: true, trailer: true },
    fields: ['truckId', 'trailerId'],
    statuses: ['ACTIVE', 'INACTIVE'],
  },
  invoices: {
    model: 'invoice',
    search: ['invoiceNumber'],
    include: invoiceInclude,
    fields: ['customerId', 'loadId'],
    deleted: true,
    date: 'invoiceDate',
    statuses: [
      'DRAFT',
      'SENT',
      'DUE_SOON',
      'OVERDUE',
      'PARTIALLY_PAID',
      'PAID',
      'VOID',
    ],
  },
  payments: {
    model: 'payment',
    search: ['referenceNumber'],
    include: {
      customer: true,
      paymentAllocation_payment: {
        include: { invoice: { include: invoiceInclude } },
      },
    },
    fields: ['customerId'],
    deleted: true,
    date: 'paymentDate',
  },
  settlements: {
    model: 'driverSettlement',
    search: ['settlementNumber'],
    include: {
      driver: true,
      settlementLineItem_settlement: { include: { load: loadNumber } },
    },
    fields: ['driverId'],
    statuses: ['DRAFT', 'APPROVED', 'PAID', 'VOID'],
    date: 'periodStart',
  },
  'per-diems': {
    model: 'perDiemEntry',
    search: [],
    include: {
      driver: true,
      trip: { include: tripAssets },
      settlement: { select: { id: true, settlementNumber: true } },
    },
    fields: ['driverId', 'tripId'],
    statuses: ['SUGGESTED', 'APPROVED', 'REJECTED', 'SETTLED'],
    date: 'date',
  },
  documents: {
    model: 'document',
    search: ['fileName'],
    include: { load: { include: loadInclude }, trip: { include: tripAssets } },
    fields: ['loadId', 'tripId'],
    statuses: ['UPLOADED', 'VERIFIED', 'ARCHIVED'],
  },
  inbox: {
    model: 'inboxItem',
    search: ['rawText'],
    include: { document: true, extractionResult_inboxItem: true },
    statuses: ['NEW', 'PROCESSING', 'NEEDS_REVIEW', 'PROCESSED', 'IGNORED'],
    date: 'receivedAt',
  },
  'expense-categories': { model: 'expenseCategory', search: ['name'] },
  'ifta-quarters': { model: 'iftaQuarter', search: [] },
  'ifta-mileage': {
    model: 'tripJurisdictionMileage',
    search: ['jurisdiction'],
    include: { trip: tripNumber },
    fields: ['tripId', 'truckId'],
    date: 'date',
  },
};
class WorkspaceQuery extends PageQuery {
  @Text(false, 40) status?: string;
  @Text(false, 40) purpose?: string;
  @Text(false, 100) origin?: string;
  @Text(false, 100) destination?: string;
  @Text(false, 40) tab?: string;
  @Id() trailerId?: string;
  @Id() loadId?: string;
  @Id() categoryId?: string;
  @Id() invoiceId?: string;
  @Id() vendorId?: string;
  @Text(false, 4000) filters?: string;
}
@Injectable()
class WorkspaceReadService {
  constructor(
    @Inject(PrismaService) private db: PrismaService,
    @Inject(ProfitabilityService) private profits: ProfitabilityService,
  ) {}
  private resource(name: string) {
    const config = Object.hasOwn(registry, name) ? registry[name] : undefined;
    if (!config) throw new BadRequestException('Unknown resource.');
    return config;
  }
  private delegate(name: string) {
    return (this.db as unknown as Record<string, ReadDelegate>)[
      this.resource(name).model
    ]!;
  }
  private where(a: Actor, name: string, q: WorkspaceQuery): RecordRow {
    const config = this.resource(name);
    const where: RecordRow = {
      companyId: a.companyId,
      ...(config.deleted ? { deletedAt: null } : {}),
    };
    if (q.status) {
      if (!config.statuses?.includes(q.status))
        throw new BadRequestException('Unsupported status filter.');
      Object.assign(
        where,
        name === 'invoices'
          ? invoiceStatusFilter(q.status as InvoiceStatus)
          : { status: q.status },
      );
    }
    if (q.search && config.search.length)
      where.OR = config.search.map((field) => ({
        [field]: { contains: q.search, mode: 'insensitive' },
      }));
    for (const field of config.fields ?? [])
      if ((q as RecordRow)[field]) where[field] = (q as RecordRow)[field];
    if (q.dateFrom || q.dateTo)
      where[config.date ?? 'createdAt'] = dateRange(q);
    if (name === 'invoices' && q.loadId) {
      delete where.loadId;
      where.invoiceLineItem_invoice = { some: { loadId: q.loadId } };
    }
    if (name === 'fuel' && q.purpose === 'ifta') where.fuelType = 'DIESEL';
    if (name === 'loads') {
      if (q.search)
        where.OR.push(
          { customer: { name: { contains: q.search, mode: 'insensitive' } } },
          {
            loadStop_load: {
              some: {
                OR: [
                  { city: { contains: q.search, mode: 'insensitive' } },
                  { state: { equals: q.search, mode: 'insensitive' } },
                ],
              },
            },
          },
        );
      if (q.dateFrom || q.dateTo) {
        delete where.createdAt;
        where.loadStop_load = {
          some: { type: 'PICKUP', appointmentStart: dateRange(q) },
        };
      }
      delete where.tripId;
      delete where.truckId;
      delete where.driverId;
      delete where.trailerId;
      if (q.truckId || q.driverId || q.trailerId)
        where.tripLoad_load = {
          some: {
            status: { not: 'REMOVED' },
            trip: {
              truckId: q.truckId,
              driverId: q.driverId,
              trailerId: q.trailerId,
            },
          },
        };
      if (q.tripId)
        where.tripLoad_load = {
          some: { tripId: q.tripId, status: { not: 'REMOVED' } },
        };
      const conditions: RecordRow[] = [];
      if (q.origin)
        conditions.push({
          loadStop_load: {
            some: {
              type: 'PICKUP',
              OR: [
                { city: { contains: q.origin, mode: 'insensitive' } },
                { state: { equals: q.origin, mode: 'insensitive' } },
              ],
            },
          },
        });
      if (q.destination)
        conditions.push({
          loadStop_load: {
            some: {
              type: 'DELIVERY',
              OR: [
                { city: { contains: q.destination, mode: 'insensitive' } },
                { state: { equals: q.destination, mode: 'insensitive' } },
              ],
            },
          },
        });
      if (conditions.length) where.AND = conditions;
      const tabs: Record<string, string[]> = {
        Available: ['AVAILABLE'],
        Dispatched: ['DISPATCHED', 'PICKED_UP', 'IN_TRANSIT'],
        Delivered: ['DELIVERED'],
        Unpaid: ['DELIVERED', 'INVOICED'],
        Paid: ['PAID'],
      };
      if (q.tab && tabs[q.tab] && !q.status) where.status = { in: tabs[q.tab] };
      if (q.tab === 'Needs Attention')
        where.loadStop_load = { some: { appointmentStart: null } };
    }
    if (name === 'trips') {
      if (q.origin)
        where.startLocation = { contains: q.origin, mode: 'insensitive' };
      if (q.destination)
        where.endLocation = { contains: q.destination, mode: 'insensitive' };
    }
    if (q.purpose === 'available') {
      if (name === 'trucks' || name === 'trailers') {
        where.status = 'AVAILABLE';
        where[name === 'trucks' ? 'trip_truck' : 'trip_trailer'] = {
          none: activeTrip,
        };
      } else if (name === 'drivers') {
        where.status = 'ACTIVE';
        where.trip_driver = { none: activeTrip };
      } else if (name === 'trips') where.status = 'PLANNED';
      else if (name === 'loads') {
        where.status = 'AVAILABLE';
        where.tripLoad_load = {
          none: { status: { notIn: ['REMOVED', 'COMPLETED'] } },
        };
      }
    }
    const columnFilters = columnFilterWhere(name, q.filters);
    if (columnFilters.length)
      where.AND = [...(Array.isArray(where.AND) ? where.AND : []), ...columnFilters];
    if (q.purpose === 'invoice-eligible' && name === 'loads') {
      where.status = 'DELIVERED';
      where.invoiceLineItem_load = {
        none: {
          invoice: {
            status: { not: 'VOID' },
            ...(q.invoiceId ? { id: { not: q.invoiceId } } : {}),
          },
        },
      };
    }
    return where;
  }
  private invoice(row: RecordRow) {
    const paid = sum(
      (row.paymentAllocation_invoice ?? []).map((v: RecordRow) => v.amount),
    );
    return {
      ...row,
      status: effectiveInvoiceStatus(row.status, row.dueDate),
      paidAmount: paid,
      balance: decimal(row.total).minus(paid),
    };
  }
  async page(a: Actor, name: string, q: WorkspaceQuery) {
    const delegate = this.delegate(name),
      where = this.where(a, name, q),
      config = this.resource(name);
    const [rows, total] = await Promise.all([
      delegate.findMany({
        where,
        ...pageArgs(q),
        ...(config.include ? { include: config.include } : {}),
      }),
      delegate.count({ where }),
    ]);
    const data =
      name === 'invoices' ? rows.map((row) => this.invoice(row)) : rows;
    return {
      ...paged(data, total, q),
      financials: await this.financials(a, name, rows),
    };
  }
  async detail(a: Actor, name: string, id: string) {
    const row = found(
      await this.delegate(name).findFirst({
        where: { ...this.where(a, name, new WorkspaceQuery()), id },
        include: this.resource(name).include,
      }),
      'Record',
    );
    const related: Record<string, unknown> = {};
    const filter =
      name === 'trailers'
        ? { trailerId: id }
        : name === 'vendors'
          ? { vendorId: id }
          : name === 'trucks'
            ? { truckId: id }
            : name === 'drivers'
              ? { driverId: id }
              : name === 'customers'
                ? { customerId: id }
                : name === 'trips'
                  ? { tripId: id }
                  : name === 'loads'
                    ? { loadId: id }
                    : null;
    if (filter)
      for (const resource of [
        'trips',
        'loads',
        'expenses',
        'fuel',
        'invoices',
        'payments',
        'settlements',
        'per-diems',
        'documents',
        'maintenance',
        'maintenance-schedules',
      ]) {
        if (
          resource === name ||
          !this.resource(resource).fields?.some((field) => field in filter)
        )
          continue;
        related[resource] = await this.page(
          a,
          resource,
          Object.assign(new WorkspaceQuery(), filter),
        );
      }
    return {
      data: name === 'invoices' ? this.invoice(row) : row,
      related,
      financials: await this.financials(a, name, [row]),
    };
  }
  private async financials(a: Actor, name: string, rows: RecordRow[]) {
    const result: Record<string, unknown> = {};
    if (name === 'trips' || name === 'loads') {
      const tripIds: string[] =
        name === 'trips'
          ? rows.map((r) => r.id)
          : rows.flatMap((r) =>
              (r.tripLoad_load ?? []).map((link: RecordRow) => link.tripId),
            );
      for (const summary of await this.profits.trips(a, [
        ...new Set(tripIds),
      ])) {
        result['trip:' + summary.tripId] = summary;
        for (const load of summary.loadProfits)
          result['load:' + load.loadId] = load;
      }
      if (name === 'loads') {
        const unassigned = rows.filter((r) => !result['load:' + r.id]);
        const expenses = await this.db.expense.groupBy({
          by: ['loadId'],
          where: {
            companyId: a.companyId,
            deletedAt: null,
            loadId: { in: unassigned.map((r) => r.id) },
          },
          _sum: { amount: true },
        });
        for (const row of unassigned) {
          const costs =
              expenses.find((e) => e.loadId === row.id)?._sum.amount ??
              decimal(0),
            revenue =
              row.status === 'CANCELLED' ? decimal(0) : decimal(row.rate);
          result['load:' + row.id] = {
            revenue,
            expenses: costs,
            costs,
            profit: revenue.minus(costs),
          };
        }
      }
    }
    if (['trucks', 'trailers', 'drivers'].includes(name)) {
      const field =
        name === 'trucks'
          ? 'truckId'
          : name === 'trailers'
            ? 'trailerId'
            : 'driverId';
      const ids = rows.map((r) => r.id);
      const trips = await this.db.trip.findMany({
        where: { companyId: a.companyId, [field]: { in: ids } },
        select: {
          id: true,
          truckId: true,
          trailerId: true,
          driverId: true,
          startDate: true,
        },
      });
      const summaries = await this.profits.trips(
        a,
        trips.map((t) => t.id),
      );
      const overhead = await this.db.expense.findMany({
        where: {
          companyId: a.companyId,
          [field]: { in: ids },
          deletedAt: null,
          tripId: null,
          loadId: null,
        },
        select: {
          amount: true,
          truckId: true,
          trailerId: true,
          driverId: true,
        },
      });
      for (const row of rows) {
        const tripIds = new Set(
          trips.filter((t) => t[field] === row.id).map((t) => t.id),
        );
        const values = summaries.filter((v) => tripIds.has(v.tripId));
        const sumKey = (
          key:
            | 'revenue'
            | 'expenses'
            | 'driverCost'
            | 'operatingCost'
            | 'loadedMiles'
            | 'deadheadMiles'
            | 'totalMiles'
            | 'profit',
        ) => sum(values.map((v) => v[key]));
        const extra = sum(
          overhead.filter((e) => e[field] === row.id).map((e) => e.amount),
        );
        result[name.slice(0, -1) + ':' + row.id] = {
          revenue: sumKey('revenue'),
          expenses: sumKey('expenses').plus(extra),
          driverCost: sumKey('driverCost'),
          operatingCost: sumKey('operatingCost'),
          profit: sumKey('profit').minus(extra),
          loadedMiles: sumKey('loadedMiles'),
          deadheadMiles: sumKey('deadheadMiles'),
          totalMiles: sumKey('totalMiles'),
        };
      }
      if (name === 'drivers') {
        const now = new Date(),
          month = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
          );
        const [settlements, tripCounts, loadCounts] = await Promise.all([
          this.db.driverSettlement.findMany({
            where: {
              companyId: a.companyId,
              driverId: { in: ids },
              status: { not: 'VOID' },
            },
            orderBy: { createdAt: 'desc' },
          }),
          this.db.trip.groupBy({
            by: ['driverId'],
            where: {
              companyId: a.companyId,
              driverId: { in: ids },
              startDate: { gte: month },
            },
            _count: true,
          }),
          this.db.tripLoad.findMany({
            where: {
              companyId: a.companyId,
              status: { not: 'REMOVED' },
              trip: { driverId: { in: ids }, startDate: { gte: month } },
            },
            select: { trip: { select: { driverId: true } } },
          }),
        ]);
        for (const row of rows) {
          const monthPay = settlements.filter(
              (s) => s.driverId === row.id && s.periodStart >= month,
            ),
            open = settlements.find(
              (s) =>
                s.driverId === row.id &&
                ['DRAFT', 'APPROVED'].includes(s.status),
            );
          result['driver-stats:' + row.id] = {
            trips: tripCounts.find((t) => t.driverId === row.id)?._count ?? 0,
            loads: loadCounts.filter((l) => l.trip.driverId === row.id).length,
            miles: sum(
              summaries
                .filter((summary) =>
                  trips.some(
                    (t) =>
                      t.id === summary.tripId &&
                      t.driverId === row.id &&
                      t.startDate &&
                      t.startDate >= month,
                  ),
                )
                .map((summary) => summary.totalMiles),
            ),
            grossPay: sum(monthPay.map((s) => s.grossPay)),
            reimbursements: sum(monthPay.map((s) => s.reimbursements)),
            deductions: sum(monthPay.map((s) => s.deductions)),
            perDiem: sum(monthPay.map((s) => s.perDiem)),
          };
          result['driver-period:' + row.id] = {
            loadPay: open?.grossPay ?? decimal(0),
            reimbursements: open?.reimbursements ?? decimal(0),
            deductions: open?.deductions ?? decimal(0),
            perDiem: open?.perDiem ?? decimal(0),
            bonuses: open?.bonuses ?? decimal(0),
            estimatedNet: open?.netPay ?? decimal(0),
          };
        }
      }
    }
    if (name === 'customers' || name === 'vendors') {
      const ids = rows.map((r) => r.id);
      if (name === 'vendors') {
        const totals = await this.db.expense.groupBy({
          by: ['vendorId'],
          where: {
            companyId: a.companyId,
            vendorId: { in: ids },
            deletedAt: null,
          },
          _sum: { amount: true },
          _count: true,
        });
        for (const row of rows) {
          const total = totals.find((t) => t.vendorId === row.id);
          result['vendor:' + row.id] = {
            spend: total?._sum.amount ?? decimal(0),
            transactions: total?._count ?? 0,
          };
        }
      } else {
        const loads = await this.db.load.findMany({
          where: {
            companyId: a.companyId,
            customerId: { in: ids },
            deletedAt: null,
            status: { not: 'CANCELLED' },
          },
          include: { tripLoad_load: { where: { status: { not: 'REMOVED' } } } },
        });
        const reports = await this.profits.trips(a, [
          ...new Set(
            loads.flatMap((l) => l.tripLoad_load.map((t) => t.tripId)),
          ),
        ]);
        const invoices = await this.db.invoice.findMany({
          where: {
            companyId: a.companyId,
            customerId: { in: ids },
            deletedAt: null,
            status: { not: 'VOID' },
          },
          include: {
            paymentAllocation_invoice: {
              where: { payment: { deletedAt: null } },
            },
          },
        });
        const direct = await this.db.expense.groupBy({
          by: ['loadId'],
          where: {
            companyId: a.companyId,
            deletedAt: null,
            loadId: {
              in: loads.filter((l) => !l.tripLoad_load.length).map((l) => l.id),
            },
          },
          _sum: { amount: true },
        });
        for (const row of rows) {
          const customerLoads = loads.filter((l) => l.customerId === row.id),
            bills = invoices.filter((i) => i.customerId === row.id),
            revenue = sum(customerLoads.map((l) => l.rate));
          const profit = sum(
            customerLoads.map(
              (l) =>
                reports
                  .flatMap((r) => r.loadProfits)
                  .find((p) => p.loadId === l.id)?.profit ??
                l.rate.minus(
                  direct.find((e) => e.loadId === l.id)?._sum.amount ?? 0,
                ),
            ),
          );
          result['customer:' + row.id] = {
            totalMiles: sum(
              customerLoads.map(
                (l) =>
                  reports
                    .flatMap((r) => r.loadProfits)
                    .find((p) => p.loadId === l.id)?.attributableMiles ?? 0,
              ),
            ),
            loads: customerLoads.length,
            revenue,
            profit,
            outstanding: sum(
              bills
                .filter((i) => i.status !== 'DRAFT')
                .map((i) => this.invoice(i).balance),
            ),
            paid: sum(bills.map((i) => this.invoice(i).paidAmount)),
          };
        }
      }
    }
    return result;
  }
  async search(a: Actor, q: WorkspaceQuery) {
    if (!q.search?.trim()) return [];
    const names = [
      'loads',
      'trips',
      'customers',
      'vendors',
      'trucks',
      'drivers',
      'invoices',
      'documents',
    ];
    const icons = [
      'pi-box',
      'pi-directions',
      'pi-building',
      'pi-shop',
      'pi-truck',
      'pi-user',
      'pi-receipt',
      'pi-file',
    ];
    const pages = await Promise.all(
      names.map(async (name, index) => {
        const rows = await this.delegate(name).findMany({
          where: this.where(a, name, q),
          take: 3,
          orderBy: { createdAt: 'desc' },
        });
        return rows.map((row) => ({
          label:
            row.loadNumber ??
            row.tripNumber ??
            row.name ??
            row.unitNumber ??
            row.invoiceNumber ??
            row.fileName ??
            [row.firstName, row.lastName].join(' '),
          detail: name,
          link: name === 'documents' ? '/documents' : '/' + name + '/' + row.id,
          icon: icons[index],
        }));
      }),
    );
    return pages.flat();
  }
  async dashboard(a: Actor) {
    const where = { companyId: a.companyId };
    const [
      finance,
      activeTrips,
      availableTrucks,
      openInvoices,
      openSettlements,
      recentTrips,
      recentLoads,
      inbox,
    ] = await Promise.all([
      this.profits.overview(a),
      this.db.trip.count({
        where: { ...where, status: { in: ['DISPATCHED', 'IN_PROGRESS'] } },
      }),
      this.db.truck.count({
        where: {
          ...where,
          status: 'AVAILABLE',
          trip_truck: { none: activeTrip },
        },
      }),
      this.db.invoice.findMany({
        where: {
          ...where,
          deletedAt: null,
          status: { notIn: ['VOID', 'PAID', 'DRAFT'] },
        },
        include: {
          paymentAllocation_invoice: {
            where: { payment: { deletedAt: null } },
          },
        },
      }),
      this.db.driverSettlement.aggregate({
        where: { ...where, status: { in: ['DRAFT', 'APPROVED'] } },
        _sum: { netPay: true },
        _count: true,
      }),
      this.page(
        a,
        'trips',
        Object.assign(new WorkspaceQuery(), { pageSize: 5 }),
      ),
      this.page(
        a,
        'loads',
        Object.assign(new WorkspaceQuery(), { pageSize: 5 }),
      ),
      this.db.inboxItem.count({ where: { ...where, status: 'NEW' } }),
    ]);
    const [availableLoads, maintenanceDue, missingFuelState, missingMileage] =
      await Promise.all([
        this.db.load.count({
          where: { ...where, deletedAt: null, status: 'AVAILABLE' },
        }),
        this.db.maintenanceSchedule.count({
          where: {
            ...where,
            status: 'ACTIVE',
            nextDueDate: { lte: new Date(Date.now() + 30 * 86400000) },
          },
        }),
        this.db.fuelTransaction.count({
          where: { ...where, deletedAt: null, state: null, fuelType: 'DIESEL' },
        }),
        this.db.trip.count({
          where: {
            ...where,
            status: 'COMPLETED',
            tripJurisdictionMileage_trip: { none: {} },
          },
        }),
      ]);
    return {
      finance,
      activeTrips,
      availableTrucks,
      availableLoads,
      maintenanceDue,
      iftaExceptions: missingFuelState + missingMileage,
      outstandingBalance: sum(openInvoices.map((i) => this.invoice(i).balance)),
      overdueInvoices: openInvoices.filter((i) => i.dueDate < new Date())
        .length,
      openSettlements: openSettlements._count,
      settlementBalance: openSettlements._sum.netPay ?? decimal(0),
      unreadInbox: inbox,
      recentTrips,
      recentLoads,
    };
  }
}
@ApiTags('workspace-read-models')
@AreaAccess('dispatch')
@Controller('workspace')
class WorkspaceController {
  constructor(private readonly service: WorkspaceReadService) {}
  @Get('search') search(@CurrentUser() a: Actor, @Query() q: WorkspaceQuery) {
    return this.service.search(a, q);
  }
  @Get('dashboard') dashboard(@CurrentUser() a: Actor) {
    return this.service.dashboard(a);
  }
  @Get(':resource') page(
    @CurrentUser() a: Actor,
    @Param('resource') resource: string,
    @Query() q: WorkspaceQuery,
  ) {
    return this.service.page(a, resource, q);
  }
  @Get(':resource/:id') detail(
    @CurrentUser() a: Actor,
    @Param('resource') resource: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(a, resource, id);
  }
}
@Module({
  imports: [ProfitabilityModule],
  controllers: [WorkspaceController],
  providers: [WorkspaceReadService],
})
export class WorkspaceModule {}
