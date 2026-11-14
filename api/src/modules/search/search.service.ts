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
        icon: 'pi-box',
      },
      {
        name: 'trips',
        delegate: this.db.trip as unknown as ReadDelegate,
        where: tripWhere(a, q),
        icon: 'pi-directions',
      },
      {
        name: 'customers',
        delegate: this.db.customer as unknown as ReadDelegate,
        where: customerWhere(a, q),
        icon: 'pi-building',
      },
      {
        name: 'vendors',
        delegate: this.db.vendor as unknown as ReadDelegate,
        where: vendorWhere(a, q),
        icon: 'pi-shop',
      },
      {
        name: 'trucks',
        delegate: this.db.truck as unknown as ReadDelegate,
        where: truckWhere(a, q),
        icon: 'pi-truck',
      },
      {
        name: 'drivers',
        delegate: this.db.driver as unknown as ReadDelegate,
        where: driverWhere(a, q),
        icon: 'pi-user',
      },
      {
        name: 'invoices',
        delegate: this.db.invoice as unknown as ReadDelegate,
        where: invoiceWhere(a, q),
        icon: 'pi-receipt',
      },
      {
        name: 'documents',
        delegate: this.db.document as unknown as ReadDelegate,
        where: documentWhere(a, q),
        icon: 'pi-file',
      },
      {
        name: 'expenses',
        delegate: this.db.expense as unknown as ReadDelegate,
        where: expenseWhere(a, q),
        icon: 'pi-money-bill',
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
          icon: source.icon,
        }));
      }),
    );
    return results.flat();
  }
}
