import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it, vi } from 'vitest';
import { featureService } from '../../../test/feature-read-fixtures.js';
import type { Actor } from '../../modules/auth/actor.js';
import { ListQuery } from './list-query.dto.js';

const actor = { companyId: 'company-1' } as Actor;
describe('resource table scope before pagination', () => {
  it.each(['driver-1', 'driver-2'])(
    'scopes loads through retained trip assignments for %s',
    async (driverId) => {
      const load = {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      };
      await featureService('loads', { load }).list(
        actor,
        Object.assign(new ListQuery(), { driverId, page: 3, pageSize: 10 }),
      );
      expect(load.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20,
          take: 10,
          where: expect.objectContaining({
            companyId: 'company-1',
            tripLoad_load: {
              some: {
                status: { not: 'REMOVED' },
                trip: { driverId, truckId: undefined, trailerId: undefined },
              },
            },
          }),
        }),
      );
      expect(load.count).toHaveBeenCalledWith({
        where: load.findMany.mock.calls[0][0].where,
      });
    },
  );
  it('accepts the maintenance relation in the validated query DTO and applies it to expense paging', async () => {
    const id = '00000000-0000-4000-8000-000000000001';
    const query = plainToInstance(ListQuery, {
      maintenanceRecordId: id,
      page: 2,
    });
    expect(
      await validate(query, { whitelist: true, forbidNonWhitelisted: true }),
    ).toEqual([]);
    const expense = {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
    };
    await featureService('expenses', { expense }).list(actor, query);
    expect(expense.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        where: expect.objectContaining({
          companyId: 'company-1',
          maintenanceRecordId: id,
        }),
      }),
    );
  });
});
