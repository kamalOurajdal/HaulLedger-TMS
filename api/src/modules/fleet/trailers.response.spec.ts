import { describe, expect, it, vi } from 'vitest';
import {
  featureRecord,
  featureService,
} from '../../../test/feature-read-fixtures.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { Actor } from '../auth/actor.js';
import { activeTrip } from '../trips/trips.includes.js';

const actor = { companyId: 'company-1' } as Actor;

describe('trailer current trip response', () => {
  it.each(['PLANNED', 'DISPATCHED', 'IN_PROGRESS', null])(
    'returns the single current trip or null for %s',
    async (status) => {
      const trip = status
        ? {
            id: 'trip-1',
            tripNumber: 'T-100',
            status,
            trailerId: 'trailer-1',
            driver: { id: 'driver-1', firstName: 'Alex', lastName: 'Smith' },
            truck: { id: 'truck-1', unitNumber: 'Truck-1' },
          }
        : null;
      const row = featureRecord('trailers', {
        id: 'trailer-1',
        unitNumber: 'Trailer-1',
        status: 'AVAILABLE',
        trip_trailer: trip ? [trip] : [],
      });
      const trailer = {
        findFirst: vi.fn().mockResolvedValue(row),
        findMany: vi.fn().mockResolvedValue([row]),
        count: vi.fn().mockResolvedValue(1),
      };
      const service = featureService('trailers', { trailer });
      vi.spyOn(service, 'financials').mockResolvedValue({
        'trailer:trailer-1': { revenue: '100', margin: '25' },
      });
      const detail = await service.detail(actor, 'trailer-1');
      // Cover both database sorting and financial report sorting after response mapping.
      for (const sortBy of ['createdAt', 'report.margin']) {
        const page = await service.list(
          actor,
          Object.assign(new ListQuery(), { sortBy, sortOrder: 'asc' }),
        );
        expect(page.data[0]).toEqual(detail.data);
        expect(page.data[0]).not.toHaveProperty('trip_trailer');
        expect(page.meta.total).toBe(1);
      }
      expect(detail.data.currentTrip).toEqual(trip);
      expect(detail.data.financials).toEqual({ revenue: '100', margin: '25' });
      expect(detail.data.lifecycle.deactivate.allowed).toBe(!trip);
      expect(row.trip_trailer).toEqual(trip ? [trip] : []);
      expect(
        trailer.findFirst.mock.calls[0][0].include.trip_trailer,
      ).toMatchObject({
        where: activeTrip,
        take: 1,
        include: { driver: true, truck: true },
      });
    },
  );
});
