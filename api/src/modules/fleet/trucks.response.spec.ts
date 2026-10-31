import { describe, expect, it, vi } from 'vitest';
import {
  featureRecord,
  featureService,
} from '../../../test/feature-read-fixtures.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { Actor } from '../auth/actor.js';
import { activeTrip } from '../trips/trips.includes.js';

const actor = { companyId: 'company-1' } as Actor;

describe('truck current trip response', () => {
  it.each(['PLANNED', 'DISPATCHED', 'IN_PROGRESS', null])(
    'returns the single current trip or null for %s',
    async (status) => {
      const trip = status
        ? {
            id: 'trip-1',
            tripNumber: 'T-100',
            status,
            truckId: 'truck-1',
            driver: { id: 'driver-1', firstName: 'Alex', lastName: 'Smith' },
            trailer: { id: 'trailer-1', unitNumber: 'Trailer-1' },
          }
        : null;
      const row = featureRecord('trucks', {
        id: 'truck-1',
        unitNumber: 'Truck-1',
        status: 'AVAILABLE',
        trip_truck: trip ? [trip] : [],
      });
      const truck = {
        findFirst: vi.fn().mockResolvedValue(row),
        findMany: vi.fn().mockResolvedValue([row]),
        count: vi.fn().mockResolvedValue(1),
      };
      const service = featureService('trucks', { truck });
      vi.spyOn(service, 'financials').mockResolvedValue({
        'truck:truck-1': { revenue: '100', margin: '25' },
      });
      const detail = await service.detail(actor, 'truck-1');
      // Cover both database sorting and financial report sorting after response mapping.
      for (const sortBy of ['createdAt', 'report.margin']) {
        const page = await service.list(
          actor,
          Object.assign(new ListQuery(), { sortBy, sortOrder: 'asc' }),
        );
        expect(page.data[0]).toEqual(detail.data);
        expect(page.data[0]).not.toHaveProperty('trip_truck');
        expect(page.meta.total).toBe(1);
      }
      expect(detail.data.currentTrip).toEqual(trip);
      expect(detail.data.financials).toEqual({ revenue: '100', margin: '25' });
      expect(detail.data.lifecycle.deactivate.allowed).toBe(!trip);
      expect(row.trip_truck).toEqual(trip ? [trip] : []);
      expect(truck.findFirst.mock.calls[0][0].include.trip_truck).toMatchObject(
        {
          where: activeTrip,
          take: 1,
          include: { driver: true, trailer: true },
        },
      );
    },
  );
});
