import { describe, expect, it } from 'vitest';
import { loads, loadStops, tripSegments, tripStops } from '../../testing/records';
import { calculateSettlement, calculateTripMargin, calculateTripRevenue } from './finance';
import { calculateDeduction, calculateReimbursement } from './money';
import {
  activeLoadIds,
  buildTripSegments,
  calculateDeadheadMiles,
  calculateTripMiles,
  loadMileageWeights,
  validateStopSequence,
} from './route';
describe('physical route calculations', () => {
  const stops = tripStops.filter((s) => s.tripId === 'T-104');
  const segments = tripSegments.filter((s) => s.tripId === 'T-104');
  const own = loads.filter((l) => ['HL-1030', 'HL-1031'].includes(l.id));
  it('supports overlapping freight without double counting physical distance', () => {
    expect(segments.map(activeLoadIds)).toEqual([
      [],
      ['HL-1030'],
      ['HL-1030', 'HL-1031'],
      ['HL-1031'],
    ]);
    expect(segments.map((s) => s.plannedMiles)).toEqual(['92', '30', '250', '170']);
    expect(calculateTripMiles(segments)).toEqual({
      loadedMiles: 450,
      deadheadMiles: 92,
      totalMiles: 542,
    });
    expect(
      loadMileageWeights(
        own.map((l) => l.id),
        segments,
      ),
    ).toEqual([247, 295]);
  });
  it('rejects delivery before pickup with the customer load number', () => {
    const invalid = [stops[0], stops[3], stops[1], stops[2], stops[4]];
    expect(validateStopSequence(invalid, loadStops, loads)).toMatchObject({
      valid: false,
      loadId: 'HL-1030',
    });
    expect(validateStopSequence(invalid, loadStops, loads).message).toContain('must be picked up');
  });
  it('keeps freight aboard between deliveries and resets on round-trip pickups', () => {
    const round = loadStops.filter((s) => s.loadId === 'HL-1056');
    const physical = round.map((s, i) => ({
      id: s.id,
      tripId: 'round',
      type: 'LOAD_STOP' as const,
      loadStopId: s.id,
      plannedSequence: i + 1,
      location: s.city + ', ' + s.state,
      companyId: s.companyId,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));
    expect(buildTripSegments(physical, round).map((s) => s.movementType)).toEqual([
      'LOADED',
      'EMPTY',
      'LOADED',
    ]);
  });
  it('uses actual zero miles rather than falling back to a plan', () => {
    expect(calculateDeadheadMiles([{ ...segments[0], actualMiles: '0' }])).toBe(0);
  });
  it('keeps reimbursements and deductions separate from original expenses', () => {
    expect(calculateReimbursement(40, 100)).toBe(40);
    expect(calculateDeduction(1000, 20)).toBe(200);
    expect(() => calculateDeduction(100, 101)).toThrow();
    expect(
      calculateSettlement([
        { type: 'LOAD_PAY', amount: '1200' },
        { type: 'REIMBURSEMENT', amount: '40' },
        { type: 'PER_DIEM', amount: '69' },
        { type: 'BONUS', amount: '100' },
        { type: 'DEDUCTION', amount: '-200' },
        { type: 'ADVANCE', amount: '-50' },
      ]).netPay,
    ).toBe(1159);
    expect(calculateTripMargin(calculateTripRevenue(own), [40, 1000])).toBe(
      Number(own[0].rate) + Number(own[1].rate) - 1040,
    );
  });
});
