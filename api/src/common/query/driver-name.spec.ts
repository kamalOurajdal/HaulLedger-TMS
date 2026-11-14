import { describe, expect, it } from 'vitest';
import { driverNameSearch } from './driver-name.js';

describe('driver name orders', () => {
  it('keeps a single name as one spelling', () => {
    expect(driverNameSearch('  Smith ')).toEqual(['Smith']);
    expect(driverNameSearch('')).toEqual([]);
    expect(driverNameSearch(null)).toEqual([]);
  });

  it('matches first-last and last-first', () => {
    expect(driverNameSearch('John Smith')).toEqual([
      'John Smith',
      'Smith John',
    ]);
    expect(driverNameSearch('Smith John')).toEqual([
      'Smith John',
      'John Smith',
    ]);
    expect(driverNameSearch('  John   Smith  ')).toEqual([
      'John Smith',
      'Smith John',
    ]);
  });

  it('covers a multi-word last name in either position', () => {
    expect(driverNameSearch('John Van Berg')).toEqual([
      'John Van Berg',
      'Berg John Van',
      'Van Berg John',
    ]);
    expect(driverNameSearch('Van Berg John')).toEqual([
      'Van Berg John',
      'John Van Berg',
      'Berg John Van',
    ]);
  });
});
