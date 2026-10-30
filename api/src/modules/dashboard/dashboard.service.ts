import { Inject, Injectable } from '@nestjs/common';
import { CustomerStatus } from '../customers/customers.enums.js';
import { decimal, sum } from '../../common/domain/money.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { AssetStatus } from '../fleet/fleet.enums.js';
import { InboxStatus } from '../inbox/inbox.enums.js';
import { invoiceReadRow } from '../invoices/invoice-status.js';
import { InvoiceStatus } from '../invoices/invoices.enums.js';
import { LoadStatus } from '../loads/loads.enums.js';
import { LoadsService } from '../loads/loads.service.js';
import { ProfitabilityService } from '../profitability/profitability.service.js';
import { SettlementStatus } from '../settlements/settlements.enums.js';
import { TripStatus } from '../trips/trips.enums.js';
import { activeTrip } from '../trips/trips.includes.js';
import { TripsService } from '../trips/trips.service.js';
@Injectable()
export class DashboardService {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(ProfitabilityService)
    private readonly profits: ProfitabilityService,
    @Inject(LoadsService) private readonly loads: LoadsService,
    @Inject(TripsService) private readonly trips: TripsService,
  ) {}
  async get(a: Actor) {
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
        where: {
          deletedAt: null,
          ...where,
          status: { in: [TripStatus.DISPATCHED, TripStatus.IN_PROGRESS] },
        },
      }),
      this.db.truck.count({
        where: {
          deletedAt: null,
          ...where,
          status: AssetStatus.AVAILABLE,
          trip_truck: { none: activeTrip },
        },
      }),
      this.db.invoice.findMany({
        where: {
          ...where,
          deletedAt: null,
          status: {
            notIn: [
              InvoiceStatus.VOID,
              InvoiceStatus.PAID,
              InvoiceStatus.DRAFT,
            ],
          },
        },
        include: {
          paymentAllocation_invoice: {
            where: { payment: { deletedAt: null, reversedAt: null } },
          },
        },
      }),
      this.db.driverSettlement.aggregate({
        where: {
          deletedAt: null,
          ...where,
          status: { in: [SettlementStatus.DRAFT, SettlementStatus.APPROVED] },
        },
        _sum: { netPay: true },
        _count: true,
      }),
      this.trips.list(a, Object.assign(new ListQuery(), { pageSize: 5 })),
      this.loads.list(a, Object.assign(new ListQuery(), { pageSize: 5 })),
      this.db.inboxItem.count({
        where: {
          ...where,
          deletedAt: null,
          archivedAt: null,
          status: InboxStatus.NEW,
        },
      }),
    ]);
    const [availableLoads, maintenanceDue] = await Promise.all([
      this.db.load.count({
        where: { ...where, deletedAt: null, status: LoadStatus.AVAILABLE },
      }),
      this.db.maintenanceSchedule.count({
        where: {
          ...where,
          status: CustomerStatus.ACTIVE,
          nextDueDate: { lte: new Date(Date.now() + 30 * 86400000) },
        },
      }),
    ]);
    return {
      finance,
      activeTrips,
      availableTrucks,
      availableLoads,
      maintenanceDue,
      outstandingBalance: sum(
        openInvoices.map((i) => invoiceReadRow(i).balance),
      ),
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
