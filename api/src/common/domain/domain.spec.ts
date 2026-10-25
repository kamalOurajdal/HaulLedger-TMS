import { money, sum, splitMoney, percentOf } from './money.js';
import {
  buildSegments,
  validateStopSequence,
  tripMiles,
  loadMiles,
  validateCommercialStops,
} from './route.js';
import {
  allocateExpense,
  settlementTotals,
  validatePaymentAllocation,
  driverPay,
} from './finance.js';
import { aggregateIfta } from '../../modules/ifta/ifta.domain.js';
const requirements = [
  { id: 'ap', loadId: 'A', sequence: 1, type: 'PICKUP' as const },
  { id: 'ad', loadId: 'A', sequence: 2, type: 'DELIVERY' as const },
  { id: 'bp', loadId: 'B', sequence: 1, type: 'PICKUP' as const },
  { id: 'bd', loadId: 'B', sequence: 2, type: 'DELIVERY' as const },
];
const stops = [
  { id: 'start', loadStopId: null },
  ...['ap', 'bp', 'ad', 'bd'].map((id) => ({ id, loadStopId: id })),
];
const segments = buildSegments(stops, requirements).map((s, i) => ({
  ...s,
  plannedMiles: [92, 30, 250, 170][i]!,
  actualMiles: null,
}));
describe('physical movement', () => {
  it('represents overlapping loads and counts physical miles once', () => {
    expect(segments.map((s) => s.loadIds)).toEqual([
      [],
      ['A'],
      ['A', 'B'],
      ['B'],
    ]);
    const miles = tripMiles(segments);
    expect(miles.totalMiles.toString()).toBe('542');
    expect(miles.loadedMiles.toString()).toBe('450');
    expect(miles.deadheadMiles.toString()).toBe('92');
    expect(loadMiles('A', segments).toString()).toBe('247');
    expect(loadMiles('B', segments).toString()).toBe('295');
  });
  it('rejects deliveries before pickup and missing/duplicated stops', () => {
    expect(() =>
      validateStopSequence(
        [stops[0]!, stops[3]!, stops[1]!, stops[2]!, stops[4]!],
        requirements,
      ),
    ).toThrow('commercial stop order');
    expect(() =>
      validateStopSequence(stops.slice(0, -1), requirements),
    ).toThrow('every assigned');
    expect(() =>
      validateStopSequence([...stops, stops[1]!], requirements),
    ).toThrow('twice');
  });
  it('preserves empty movement between round-trip pickup groups', () => {
    const req = [
      { id: 'p1', loadId: 'A', sequence: 1, type: 'PICKUP' as const },
      { id: 'd1', loadId: 'A', sequence: 2, type: 'DELIVERY' as const },
      { id: 'p2', loadId: 'A', sequence: 3, type: 'PICKUP' as const },
      { id: 'd2', loadId: 'A', sequence: 4, type: 'DELIVERY' as const },
    ];
    expect(
      buildSegments(
        req.map((r) => ({ id: r.id, loadStopId: r.id })),
        req,
      ).map((s) => s.movementType),
    ).toEqual(['LOADED', 'EMPTY', 'LOADED']);
  });
  it('uses actual zero miles and excludes personal travel', () => {
    const miles = tripMiles([
      { ...segments[0]!, actualMiles: '0' },
      { ...segments[1]!, movementType: 'PERSONAL' },
    ]);
    expect(miles.totalMiles.toString()).toBe('0');
  });
  it('requires customer pickups and deliveries', () => {
    expect(() => validateCommercialStops([{ type: 'PICKUP' }])).toThrow(
      'pickup and one delivery',
    );
  });
});
describe('decimal financial calculations', () => {
  it('rounds money explicitly and conserves cents', () => {
    expect(money('1.005').toString()).toBe('1.01');
    expect(splitMoney('0.01', [1, 1, 1]).map(String)).toEqual([
      '0.01',
      '0',
      '0',
    ]);
    expect(sum(splitMoney('100.00', [1, 3, 7])).toString()).toBe('100');
  });
  it('supports allocation methods and exposes partial manual allocations', () => {
    const loads = [
      { id: 'A', rate: '1000' },
      { id: 'B', rate: '3000' },
    ];
    expect(
      allocateExpense('100', 'REVENUE', loads, segments).map((r) =>
        r.amount.toString(),
      ),
    ).toEqual(['25', '75']);
    expect(
      allocateExpense('100', 'MANUAL', loads, segments, [
        { loadId: 'A', amount: '60' },
      ])[0]!.amount.toString(),
    ).toBe('60');
    expect(allocateExpense('100', 'NONE', loads, segments)).toEqual([]);
    expect(() =>
      allocateExpense('100', 'MANUAL', loads, segments, [
        { loadId: 'A', amount: '101' },
      ]),
    ).toThrow('exceed');
    expect(() =>
      allocateExpense('100', 'MANUAL', loads, segments, [
        { loadId: 'foreign', amount: '50' },
      ]),
    ).toThrow('assigned');
  });
  it('uses equal allocation if all weights are zero', () => {
    expect(
      allocateExpense(
        '1',
        'ATTRIBUTABLE_MILES',
        [
          { id: 'A', rate: '0' },
          { id: 'B', rate: '0' },
        ],
        [],
      ).map((r) => r.amount.toString()),
    ).toEqual(['0.5', '0.5']);
  });
  it('calculates reimbursement and recovery without changing the original expense', () => {
    expect(percentOf('40', '100').toString()).toBe('40');
    expect(percentOf('1000', '20').toString()).toBe('200');
    expect(() => percentOf('100', '101')).toThrow('between 0 and 100');
  });
  it('derives settlement totals from signed line types', () => {
    const totals = settlementTotals([
      { type: 'LOAD_PAY', amount: '1000' },
      { type: 'REIMBURSEMENT', amount: '40' },
      { type: 'PER_DIEM', amount: '69' },
      { type: 'BONUS', amount: '50' },
      { type: 'DEDUCTION', amount: '200' },
      { type: 'ADVANCE', amount: '100' },
    ]);
    expect(totals.netPay.toString()).toBe('859');
    expect(totals.grossPay.toString()).toBe('1000');
  });
  it('rejects payment overallocations and duplicated invoices', () => {
    expect(() =>
      validatePaymentAllocation('100', [
        { invoiceId: 'a', amount: '101', balance: '1000' },
      ]),
    ).toThrow('exceed');
    expect(() =>
      validatePaymentAllocation('100', [
        { invoiceId: 'a', amount: '100', balance: '99' },
      ]),
    ).toThrow('balance');
    expect(() =>
      validatePaymentAllocation('100', [
        { invoiceId: 'a', amount: '50', balance: '100' },
        { invoiceId: 'a', amount: '50', balance: '100' },
      ]),
    ).toThrow('once');
  });
  it('requires confirmed hours for hourly pay', () => {
    expect(driverPay('HOURLY', '25', '542', '3000')).toBeNull();
    expect(driverPay('PER_MILE', '0.65', '542', '3000')?.toString()).toBe(
      '352.3',
    );
  });
});
describe('IFTA preparation', () => {
  it('combines jurisdiction miles and diesel gallons without DEF or fabricated tax', () => {
    const result = aggregateIfta(
      [{ jurisdiction: 'IL', totalMiles: '600', taxableMiles: '580' }],
      [
        { state: 'IL', fuelType: 'DIESEL', gallons: '100' },
        { state: 'IL', fuelType: 'DEF', gallons: '20' },
        { state: null, fuelType: 'DIESEL', gallons: '10' },
      ],
    );
    expect(result.totalGallons.toString()).toBe('110');
    expect(result.jurisdictions[0]?.taxPaidGallons.toString()).toBe('100');
    expect(result.unassignedGallons.toString()).toBe('10');
    expect(result.preparationOnly).toBe(true);
    expect(result.taxCalculation).toBeNull();
  });
});

import { selectJurisdictionMileage } from '../../modules/ifta/ifta.domain.js';
it('prefers confirmed mileage over another observation of the same trip and jurisdiction', () => {
  const base = {
    tripId: 'trip',
    date: new Date('2026-10-10'),
    jurisdiction: 'IL',
  };
  const selected = selectJurisdictionMileage([
    { ...base, source: 'ROUTE_ESTIMATE', totalMiles: '100' },
    { ...base, source: 'MANUAL', totalMiles: '112' },
  ]);
  expect(selected).toHaveLength(1);
  expect(selected[0]?.totalMiles).toBe('112');
});
