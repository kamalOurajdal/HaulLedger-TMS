import { describe, expect, it, vi } from 'vitest';
import {
  featureRecord,
  featureService,
} from '../../../test/feature-read-fixtures.js';
import { ListQuery } from '../../common/query/list-query.dto.js';
import type { Actor } from '../auth/actor.js';
import { activeTrip } from '../trips/trips.includes.js';

const actor = { companyId: 'company-1' } as Actor;
const trip = {
  id: 'trip-1',
  tripNumber: 'T-100',
  status: 'IN_PROGRESS',
  truck: { id: 'truck-1', unitNumber: 'Truck-1' },
};

function setup(trips: object[]) {
  const row = featureRecord('drivers', {
    id: 'driver-1',
    firstName: 'Alex',
    status: 'ACTIVE',
    trip_driver: trips,
  });
  const driver = {
    findFirst: vi.fn().mockResolvedValue(row),
    findMany: vi.fn().mockResolvedValue([row]),
    count: vi.fn().mockResolvedValue(1),
  };
  const service = featureService('drivers', { driver });
  vi.spyOn(service, 'financials').mockResolvedValue({
    'driver:driver-1': { revenue: '100' },
    'driver-stats:driver-1': { loads: 2 },
  });
  return { row, driver, service };
}

describe('driver current trip response', () => {
  it.each([
    { trips: [trip], expected: trip },
    { trips: [], expected: null },
  ])(
    'returns currentTrip in list and detail responses: $expected',
    async ({ trips, expected }) => {
      const { row, driver, service } = setup(trips);
      const detail = await service.detail(actor, 'driver-1');
      for (const sortBy of ['firstName', 'currentTrip', 'currentTruck']) {
        const page = await service.list(
          actor,
          Object.assign(new ListQuery(), { sortBy, sortOrder: 'asc' }),
        );
        expect(page.data[0]).toEqual(detail.data);
        expect(page.data[0]).not.toHaveProperty('trip_driver');
        expect(page.meta.total).toBe(1);
      }
      expect(detail.data.currentTrip).toEqual(expected);
      expect(detail.data.financials).toMatchObject({
        revenue: '100',
        stats: { loads: 2 },
      });
      expect(detail.data.lifecycle.deactivate.allowed).toBe(!expected);
      expect(row.trip_driver).toEqual(trips);
      expect(
        driver.findFirst.mock.calls[0][0].include.trip_driver,
      ).toMatchObject({
        where: activeTrip,
        take: 1,
        include: { truck: true, trailer: true },
      });
    },
  );

  it.each(['currentTrip', 'currentTruck'])(
    'sorts by %s after mapping the relation',
    async (sortBy) => {
      const { driver, service } = setup([]);
      const row = (id: string, label: string) =>
        featureRecord('drivers', {
          id,
          status: 'ACTIVE',
          trip_driver: [
            { ...trip, tripNumber: label, truck: { unitNumber: label } },
          ],
        });
      driver.findMany.mockResolvedValue([row('a', 'Zulu'), row('z', 'Alpha')]);
      const page = await service.list(
        actor,
        Object.assign(new ListQuery(), { sortBy, sortOrder: 'asc' }),
      );
      expect(page.data.map((item: { id: string }) => item.id)).toEqual([
        'z',
        'a',
      ]);
    },
  );
});
