import { describe, expect, it } from 'vitest';
import { driverNameSearch } from './driver-name.js';

describe('driver name search', () => {
  it('ignores a blank value', () => {
    expect(driverNameSearch('')).toBeNull();
    expect(driverNameSearch('   ')).toBeNull();
    expect(driverNameSearch(null)).toBeNull();
  });

  it('requires every term to appear in the stored name', () => {
    expect(driverNameSearch('  Smith ')).toEqual({
      AND: [{ name: { contains: 'Smith', mode: 'insensitive' } }],
    });
    expect(driverNameSearch('Smith John')).toEqual({
      AND: [
        { name: { contains: 'Smith', mode: 'insensitive' } },
        { name: { contains: 'John', mode: 'insensitive' } },
      ],
    });
    expect(driverNameSearch('John Van Berg')).toEqual({
      AND: [
        { name: { contains: 'John', mode: 'insensitive' } },
        { name: { contains: 'Van', mode: 'insensitive' } },
        { name: { contains: 'Berg', mode: 'insensitive' } },
      ],
    });
  });
});
