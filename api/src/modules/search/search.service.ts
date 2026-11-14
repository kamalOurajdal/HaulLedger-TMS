import { Inject, Injectable } from '@nestjs/common';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { ReadDelegate } from '../../common/query/read-model.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Actor } from '../auth/actor.js';
import { customerWhere } from '../customers/customers.read-model.js';
import { documentWhere } from '../documents/documents.read-model.js';
import { driverWhere } from '../fleet/drivers.read-model.js';
import { truckWhere } from '../fleet/trucks.read-model.js';
import { invoiceWhere } from '../invoices/invoices.read-model.js';
import { loadWhere } from '../loads/loads.read-model.js';
import { tripWhere } from '../trips/trips.read-model.js';
import { vendorWhere } from '../vendors/vendors.read-model.js';
import { expenseWhere } from '../expenses/expenses.read-model.js';
import { AppRessource } from '../../common/domain/resources.models.js';
@Injectable()
export class SearchService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  async search(a: Actor, q: ListQuery) {
    if (!q.search?.trim()) return [];
    const sources = [
      {
        name: 'loads',
        delegate: this.db.load as unknown as ReadDelegate,
        where: loadWhere(a, q),
        type: AppRessource.LOADS,
      },
      {
        name: 'trips',
        delegate: this.db.trip as unknown as ReadDelegate,
        where: tripWhere(a, q),
        type: AppRessource.TRIPS,
      },
      {
        name: 'customers',
        delegate: this.db.customer as unknown as ReadDelegate,
        where: customerWhere(a, q),
        type: AppRessource.CUSTOMERS,
      },
      {
        name: 'vendors',
        delegate: this.db.vendor as unknown as ReadDelegate,
        where: vendorWhere(a, q),
        type: AppRessource.VENDORS,
      },
      {
        name: 'trucks',
        delegate: this.db.truck as unknown as ReadDelegate,
        where: truckWhere(a, q),
        type: AppRessource.TRUCKS,
      },
      {
        name: 'drivers',
        delegate: this.db.driver as unknown as ReadDelegate,
        where: driverWhere(a, q),
        type: AppRessource.DRIVERS,
      },
      {
        name: 'invoices',
        delegate: this.db.invoice as unknown as ReadDelegate,
        where: invoiceWhere(a, q),
        type: AppRessource.INVOICES,
      },
      {
        name: 'documents',
        delegate: this.db.document as unknown as ReadDelegate,
        where: documentWhere(a, q),
        type: AppRessource.DOCUMENTS,
      },
      {
        name: 'expenses',
        delegate: this.db.expense as unknown as ReadDelegate,
        where: expenseWhere(a, q),
        type: AppRessource.EXPENSES,
      },
    ];
    const results = await Promise.all(
      sources.map(async (source) => {
        const rows = await source.delegate.findMany({
          where: source.where,
          take: 3,
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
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
          detail: source.name,
          link:
            source.name === 'documents'
              ? '/documents'
              : '/' + source.name + '/' + row.id,
          row: row,
          type: source.type,
        }));
      }),
    );
    return results.flat();
  }
}
