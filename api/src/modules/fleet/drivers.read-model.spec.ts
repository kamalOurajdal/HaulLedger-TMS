import { describe, expect, it } from 'vitest';
import { ListQuery } from '../../common/query/list-query.dto.js';
import { tableSort } from '../../common/query/table-sorting.js';
import type { Actor } from '../auth/actor.js';
import { driverReadOptions, driverWhere } from './drivers.read-model.js';

const actor = { companyId: 'company-1' } as Actor;

describe('driver name search', () => {
  it('matches a full name in either order', () => {
    expect(
      driverWhere(
        actor,
        Object.assign(new ListQuery(), { search: 'Smith John' }),
      ),
    ).toMatchObject({
      companyId: 'company-1',
      deletedAt: null,
      OR: [
        { employeeNumber: { contains: 'Smith John', mode: 'insensitive' } },
        { email: { contains: 'Smith John', mode: 'insensitive' } },
        {
          AND: [
            { name: { contains: 'Smith', mode: 'insensitive' } },
            { name: { contains: 'John', mode: 'insensitive' } },
          ],
        },
      ],
    });
  });

  it('matches a single name against the stored full name', () => {
    expect(
      driverWhere(actor, Object.assign(new ListQuery(), { search: 'Smith' }))
        .OR,
    ).toEqual([
      { employeeNumber: { contains: 'Smith', mode: 'insensitive' } },
      { email: { contains: 'Smith', mode: 'insensitive' } },
      { AND: [{ name: { contains: 'Smith', mode: 'insensitive' } }] },
    ]);
  });

  it('sorts the name column by the stored full name', () => {
    expect(tableSort(driverReadOptions.sorts, 'name', 'asc').orderBy).toEqual([
      { name: 'asc' },
      { id: 'asc' },
    ]);
  });
});
