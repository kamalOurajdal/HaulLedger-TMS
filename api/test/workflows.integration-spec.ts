import { Test } from '@nestjs/testing';
import type { INestApplicationContext } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { LoadsService } from '../src/modules/loads/loads.service.js';
import { TripsService } from '../src/modules/trips/trips.service.js';
import { DispatchService } from '../src/modules/trips/dispatch.service.js';
import { ExpensesService } from '../src/modules/expenses/expenses.service.js';
import { FuelService } from '../src/modules/fuel/fuel.service.js';
import { MaintenanceService } from '../src/modules/maintenance/maintenance.service.js';
import { InvoicesService } from '../src/modules/invoices/invoices.service.js';
import { PaymentsService } from '../src/modules/payments/payments.service.js';
import { SettlementsService } from '../src/modules/settlements/settlements.service.js';
import { PerDiemsService } from '../src/modules/per-diems/per-diems.module.js';
import { ProfitabilityService } from '../src/modules/profitability/profitability.service.js';
import { IftaService } from '../src/modules/ifta/ifta.module.js';
import { PageQuery } from '../src/common/dto/query.dto.js';
import { fixture, loadInput, date } from './fixtures.js';
let app: INestApplicationContext;
let db: PrismaService;
let f: Awaited<ReturnType<typeof fixture>>;
let loads: LoadsService;
let trips: TripsService;
let dispatch: DispatchService;
let expenses: ExpensesService;
let fuel: FuelService;
let maintenance: MaintenanceService;
let invoices: InvoicesService;
let payments: PaymentsService;
let settlements: SettlementsService;
let perDiems: PerDiemsService;
let profits: ProfitabilityService;
let ifta: IftaService;
beforeAll(async () => {
  app = await Test.createTestingModule({ imports: [AppModule] }).compile();
  await app.init();
  db = app.get(PrismaService);
  loads = app.get(LoadsService);
  trips = app.get(TripsService);
  dispatch = app.get(DispatchService);
  expenses = app.get(ExpensesService);
  fuel = app.get(FuelService);
  maintenance = app.get(MaintenanceService);
  invoices = app.get(InvoicesService);
  payments = app.get(PaymentsService);
  settlements = app.get(SettlementsService);
  perDiems = app.get(PerDiemsService);
  profits = app.get(ProfitabilityService);
  ifta = app.get(IftaService);
});
beforeEach(async () => {
  f = await fixture(db);
});
afterAll(async () => {
  await app?.close();
});
const newTrip = () => ({
  truckId: f.truck.id,
  driverId: f.driver.id,
  trailerId: f.trailer.id,
  startLocation: 'Milwaukee, WI',
  startDate: date,
});
async function assignedLoad() {
  const load = await loads.create(f.actor, loadInput(f.customer.id));
  const assignment = await dispatch.dispatch(f.actor, load.id, {
    newTrip: newTrip(),
  });
  return { load, tripId: assignment.tripId };
}
async function completedLoad() {
  const result = await assignedLoad();
  await trips.update(f.actor, result.tripId, {
    status: 'COMPLETED',
    endDate: date,
  });
  return result;
}
describe('transactional domain workflows against PostgreSQL', () => {
  it('creates loads with ordered stops and race-safe business numbers', async () => {
    const created = await Promise.all(
      Array.from({ length: 4 }, () =>
        loads.create(f.actor, loadInput(f.customer.id)),
      ),
    );
    expect(new Set(created.map((l) => l.loadNumber)).size).toBe(4);
    expect(created[0]!.stops.map((s) => s.sequence)).toEqual([1, 2]);
  });
  it('rejects foreign tenant lookup, mutation and database references', async () => {
    const other = await fixture(db);
    const load = await loads.create(f.actor, loadInput(f.customer.id));
    await expect(loads.get(other.actor, load.id)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(
      loads.update(other.actor, load.id, { rate: '1.00' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      loads.create(f.actor, loadInput(other.customer.id)),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      db.load.create({
        data: {
          companyId: f.actor.companyId,
          customerId: other.customer.id,
          loadNumber: 'CROSS-TENANT',
          rate: '100',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });
  it('creates trip + dispatch atomically and prevents duplicate active assignments', async () => {
    const { load, tripId } = await assignedLoad();
    const route = await trips.get(f.actor, tripId);
    expect(route.stops).toHaveLength(3);
    expect(route.segments).toHaveLength(2);
    await expect(
      dispatch.dispatch(f.actor, load.id, { newTrip: newTrip() }),
    ).rejects.toMatchObject({ code: 'LOAD_ALREADY_DISPATCHED' });
    expect(
      await db.trip.count({ where: { companyId: f.actor.companyId } }),
    ).toBe(1);
  });
  it('keeps reassignment history and rejects asset conflicts', async () => {
    const { load, tripId } = await assignedLoad();
    await expect(trips.create(f.actor, newTrip())).rejects.toMatchObject({
      code: 'ASSET_UNAVAILABLE',
    });
    await dispatch.remove(f.actor, load.id);
    await trips.update(f.actor, tripId, { status: 'CANCELLED' });
    const replacement = await dispatch.dispatch(f.actor, load.id, {
      newTrip: newTrip(),
    });
    expect(replacement.tripId).not.toBe(tripId);
    expect(
      (
        await db.tripLoad.findMany({
          where: { companyId: f.actor.companyId, loadId: load.id },
          orderBy: { createdAt: 'asc' },
        })
      ).map((l) => l.status),
    ).toEqual(['REMOVED', 'DISPATCHED']);
  });
  it('tracks overlapping freight, validates stop order, and reconciles profit', async () => {
    const { load, tripId } = await assignedLoad();
    const second = await loads.create(
      f.actor,
      loadInput(f.customer.id, '3000.00'),
    );
    await dispatch.dispatch(f.actor, second.id, { tripId });
    const before = await trips.get(f.actor, tripId);
    const start = before.stops.find((s) => s.type === 'TRIP_START')!;
    const a = before.stops.filter((s) =>
      load.stops.some((r) => r.id === s.loadStopId),
    );
    const b = before.stops.filter((s) =>
      second.stops.some((r) => r.id === s.loadStopId),
    );
    await expect(
      trips.reorder(f.actor, tripId, [
        start.id,
        a[1]!.id,
        a[0]!.id,
        b[0]!.id,
        b[1]!.id,
      ]),
    ).rejects.toMatchObject({ code: 'INVALID_STOP_SEQUENCE' });
    await trips.reorder(f.actor, tripId, [
      start.id,
      a[0]!.id,
      b[0]!.id,
      a[1]!.id,
      b[1]!.id,
    ]);
    const route = await trips.get(f.actor, tripId);
    const distances = new Map([
      [start.id, '92'],
      [a[0]!.id, '30'],
      [b[0]!.id, '250'],
      [a[1]!.id, '170'],
    ]);
    for (const segment of route.segments)
      await trips.segment(f.actor, tripId, segment.id, {
        plannedMiles: distances.get(segment.fromTripStopId)!,
      });
    const expense = await expenses.create(f.actor, {
      categoryId: f.categories.OTHER!,
      tripId,
      date,
      amount: '100',
      allocationMethod: 'EQUAL',
    });
    await expenses.allocate(f.actor, expense.id, {
      method: 'MANUAL',
      allocations: [{ loadId: load.id, amount: '60' }],
    });
    const result = await profits.trip(f.actor, tripId);
    expect(result.totalMiles.toString()).toBe('542');
    expect(result.loadedMiles.toString()).toBe('450');
    expect(result.deadheadMiles.toString()).toBe('92');
    expect(result.unallocatedAmount.toString()).toBe('40');
    expect(result.reconciliationDifference.toString()).toBe('0');
    expect(result.costs.toString()).toBe('506.5');
  });
  it('creates and updates exactly one ledger expense for fuel and maintenance', async () => {
    const { tripId } = await assignedLoad();
    const purchase = await fuel.create(f.actor, {
      truckId: f.truck.id,
      driverId: f.driver.id,
      tripId,
      date,
      gallons: '100',
      pricePerGallon: '3.5',
      state: 'IL',
    });
    expect(
      await db.expense.count({ where: { companyId: f.actor.companyId } }),
    ).toBe(1);
    await fuel.update(f.actor, purchase.id, { gallons: '120' });
    expect(
      (await expenses.get(f.actor, purchase.expenseId)).amount.toString(),
    ).toBe('420');
    const service = await maintenance.create(f.actor, {
      truckId: f.truck.id,
      serviceType: 'Oil',
      serviceDate: date,
      cost: '250',
    });
    expect(service.maintenance?.expenseId).toBe(service.expense.id);
    expect(
      await db.expense.count({ where: { companyId: f.actor.companyId } }),
    ).toBe(2);
    await expect(
      expenses.remove(f.actor, purchase.expenseId),
    ).rejects.toMatchObject({ code: 'LINKED_OPERATION' });
    await fuel.remove(f.actor, purchase.id);
    expect(
      await db.expense.count({
        where: { companyId: f.actor.companyId, deletedAt: null },
      }),
    ).toBe(1);
  });
  it('rolls back multi-record ledger work if a later step fails', async () => {
    await expect(
      db.transaction(async (tx) => {
        await expenses.createInTransaction(tx, f.actor, {
          categoryId: f.categories.OTHER!,
          amount: '20',
          date,
        });
        throw new Error('later operation failed');
      }),
    ).rejects.toThrow('later operation failed');
    expect(
      await db.expense.count({ where: { companyId: f.actor.companyId } }),
    ).toBe(0);
    expect(
      await db.auditLog.count({ where: { companyId: f.actor.companyId } }),
    ).toBe(0);
  });
  it('protects allocation budgets at both service and database boundaries', async () => {
    const { load, tripId } = await assignedLoad();
    const expense = await expenses.create(f.actor, {
      categoryId: f.categories.OTHER!,
      tripId,
      date,
      amount: '100',
      allocationMethod: 'NONE',
    });
    await expect(
      expenses.allocate(f.actor, expense.id, {
        method: 'MANUAL',
        allocations: [{ loadId: load.id, amount: '101' }],
      }),
    ).rejects.toMatchObject({ code: 'INVALID_ALLOCATION' });
    await expect(
      db.expenseAllocation.create({
        data: {
          companyId: f.actor.companyId,
          expenseId: expense.id,
          loadId: load.id,
          amount: '101',
          percentage: '100',
          method: 'MANUAL',
        },
      }),
    ).rejects.toThrow();
  });
  it('invoices delivered loads, records partial payments and reverses them without losing history', async () => {
    const { load } = await completedLoad();
    const invoice = await invoices.create(f.actor, {
      customerId: f.customer.id,
      invoiceDate: date,
      dueDate: new Date('2026-11-10'),
      lines: [
        {
          loadId: load.id,
          description: 'Freight',
          quantity: '1',
          rate: '2500',
        },
      ],
    });
    await invoices.send(f.actor, invoice.id);
    const partial = await payments.forInvoice(f.actor, invoice.id, {
      paymentDate: date,
      amount: '1000',
    });
    expect((await invoices.get(f.actor, invoice.id)).status).toBe(
      'PARTIALLY_PAID',
    );
    await expect(
      payments.forInvoice(f.actor, invoice.id, {
        paymentDate: date,
        amount: '1600',
      }),
    ).rejects.toMatchObject({ code: 'OVERPAYMENT' });
    const remainder = await payments.forInvoice(f.actor, invoice.id, {
      paymentDate: date,
      amount: '1500',
    });
    expect((await loads.get(f.actor, load.id)).status).toBe('PAID');
    await payments.reverse(f.actor, remainder.id);
    expect((await invoices.get(f.actor, invoice.id)).balance.toString()).toBe(
      '1500',
    );
    expect(
      await db.payment.count({ where: { companyId: f.actor.companyId } }),
    ).toBe(2);
    expect(partial.unallocatedAmount.toString()).toBe('0');
  });
  it('rejects duplicate invoices and foreign-customer load lines', async () => {
    const { load } = await completedLoad();
    const otherCustomer = await db.customer.create({
      data: { companyId: f.actor.companyId, name: 'Other payer' },
    });
    const input = {
      customerId: f.customer.id,
      invoiceDate: date,
      dueDate: date,
      lines: [
        {
          loadId: load.id,
          description: 'Freight',
          quantity: '1',
          rate: '2500',
        },
      ],
    };
    await expect(
      invoices.create(f.actor, { ...input, customerId: otherCustomer.id }),
    ).rejects.toMatchObject({ code: 'CUSTOMER_MISMATCH' });
    await invoices.create(f.actor, input);
    await expect(invoices.create(f.actor, input)).rejects.toMatchObject({
      code: 'LOAD_ALREADY_INVOICED',
    });
  });
  it('reserves reimbursement, deduction and per diem sources exactly once', async () => {
    const { load, tripId } = await completedLoad();
    const parking = await expenses.create(f.actor, {
      categoryId: f.categories.PARKING!,
      driverId: f.driver.id,
      tripId,
      date,
      amount: '40',
      paidBy: 'DRIVER',
    });
    const repair = await expenses.create(f.actor, {
      categoryId: f.categories.MAINTENANCE!,
      driverId: f.driver.id,
      tripId,
      date,
      amount: '1000',
      paidBy: 'COMPANY',
      driverAdjustmentType: 'DEDUCT',
      driverAdjustmentPercent: '20',
    });
    const parkingAdjustment = (await expenses.get(f.actor, parking.id))
      .driverAdjustments[0]!;
    const repairAdjustment = (await expenses.get(f.actor, repair.id))
      .driverAdjustments[0]!;
    const pd = await perDiems.create(f.actor, {
      driverId: f.driver.id,
      tripId,
      date,
      baseRate: '69',
    });
    await perDiems.transition(f.actor, { ids: [pd.id] }, 'approve');
    const input = {
      driverId: f.driver.id,
      periodStart: date,
      periodEnd: date,
      lines: [
        {
          type: 'LOAD_PAY' as const,
          loadId: load.id,
          description: 'Freight pay',
          amount: '1000',
        },
        {
          type: 'REIMBURSEMENT' as const,
          expenseAdjustmentId: parkingAdjustment.id,
          description: 'Parking',
          amount: '999',
        },
        {
          type: 'DEDUCTION' as const,
          expenseAdjustmentId: repairAdjustment.id,
          description: 'Repair share',
        },
        {
          type: 'PER_DIEM' as const,
          perDiemId: pd.id,
          description: 'Per diem',
        },
      ],
    };
    const settlement = await settlements.create(f.actor, input);
    expect(settlement.netPay.toString()).toBe('909');
    await expect(settlements.create(f.actor, input)).rejects.toMatchObject({
      code: 'SOURCE_ALREADY_SETTLED',
    });
    await expect(
      expenses.update(f.actor, parking.id, { amount: '50' }),
    ).rejects.toMatchObject({ code: 'SETTLEMENT_LOCKED' });
    await settlements.transition(f.actor, settlement.id, 'APPROVED');
    await settlements.transition(f.actor, settlement.id, 'PAID', date);
    expect(
      (
        await db.driverExpenseAdjustment.findUnique({
          where: { id: parkingAdjustment.id },
        })
      )?.status,
    ).toBe('SETTLED');
    expect((await perDiems.get(f.actor, pd.id)).status).toBe('SETTLED');
    const result = await profits.trip(f.actor, tripId);
    expect(result.expenses.toString()).toBe('1040');
    expect(result.driverCost.toString()).toBe('1069');
    expect(result.driverRecovery.toString()).toBe('200');
    expect(result.reconciliationDifference.toString()).toBe('0');
  });
  it('builds IFTA preparation from diesel and jurisdiction mileage', async () => {
    const { tripId } = await assignedLoad();
    await fuel.create(f.actor, {
      truckId: f.truck.id,
      tripId,
      date,
      gallons: '100',
      pricePerGallon: '3',
      state: 'IL',
    });
    await fuel.create(f.actor, {
      truckId: f.truck.id,
      tripId,
      date,
      gallons: '20',
      pricePerGallon: '3',
      state: 'IL',
      fuelType: 'DEF',
    });
    await ifta.createMileage(f.actor, {
      truckId: f.truck.id,
      tripId,
      date,
      jurisdiction: 'IL',
      totalMiles: '600',
      taxableMiles: '580',
    });
    const summary = await ifta.prepare(f.actor, { year: 2026, quarter: 4 });
    expect(summary.totalGallons.toString()).toBe('100');
    expect(summary.fleetMpg?.toString()).toBe('6');
    expect(summary.taxCalculation).toBeNull();
    expect(
      await db.iftaJurisdictionSummary.count({
        where: { companyId: f.actor.companyId },
      }),
    ).toBe(1);
  });
  it('retains adjustment identity after a draft settlement is voided', async () => {
    const parking = await expenses.create(f.actor, {
      categoryId: f.categories.PARKING!,
      driverId: f.driver.id,
      date,
      amount: '40',
      paidBy: 'DRIVER',
    });
    const adjustment = (await expenses.get(f.actor, parking.id))
      .driverAdjustments[0]!;
    const settlement = await settlements.create(f.actor, {
      driverId: f.driver.id,
      periodStart: date,
      periodEnd: date,
      lines: [
        {
          type: 'REIMBURSEMENT',
          expenseAdjustmentId: adjustment.id,
          description: 'Parking',
        },
      ],
    });
    await settlements.transition(f.actor, settlement.id, 'VOID');
    await expenses.update(f.actor, parking.id, { amount: '50' });
    const updated = (await expenses.get(f.actor, parking.id))
      .driverAdjustments[0]!;
    expect(updated.id).toBe(adjustment.id);
    expect(updated.amount.toString()).toBe('50');
    expect(
      (
        await settlements.get(f.actor, settlement.id)
      ).lines[0]!.amount.toString(),
    ).toBe('40');
  });
  it('allows only one of two concurrent dispatches of the same load', async () => {
    const load = await loads.create(f.actor, loadInput(f.customer.id));
    const results = await Promise.allSettled([
      dispatch.dispatch(f.actor, load.id, { newTrip: newTrip() }),
      dispatch.dispatch(f.actor, load.id, { newTrip: newTrip() }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(
      await db.tripLoad.count({
        where: {
          companyId: f.actor.companyId,
          loadId: load.id,
          status: 'DISPATCHED',
        },
      }),
    ).toBe(1);
    expect(
      await db.trip.count({ where: { companyId: f.actor.companyId } }),
    ).toBe(1);
  });
  it('includes unassigned overhead and bonuses in overview without counting reimbursement twice', async () => {
    await expenses.create(f.actor, {
      categoryId: f.categories.OTHER!,
      date,
      amount: '100',
    });
    const settlement = await settlements.create(f.actor, {
      driverId: f.driver.id,
      periodStart: date,
      periodEnd: date,
      lines: [{ type: 'BONUS', amount: '50', description: 'Safety bonus' }],
    });
    await settlements.transition(f.actor, settlement.id, 'APPROVED');
    const result = await profits.overview(f.actor);
    expect(result.costs.toString()).toBe('150');
    expect(result.profit.toString()).toBe('-150');
    expect(result.unassignedDriverCost.toString()).toBe('50');
  });

  it('records operational stops and delivers one load while the trip continues', async () => {
    const { load, tripId } = await assignedLoad();
    const second = await loads.create(f.actor, loadInput(f.customer.id));
    await dispatch.dispatch(f.actor, second.id, { tripId });
    const stop = await trips.addStop(f.actor, tripId, {
      type: 'FUEL',
      location: 'Gary, IN',
    });
    expect(stop.plannedSequence).not.toBe(9999);
    await trips.updateStop(f.actor, tripId, stop.id, {
      actualArrival: date,
      actualDeparture: date,
      status: 'COMPLETED',
    });
    await trips.update(f.actor, tripId, { status: 'IN_PROGRESS' });
    await trips.deliverLoad(f.actor, tripId, load.id);
    expect((await loads.get(f.actor, load.id)).status).toBe('DELIVERED');
    expect((await loads.get(f.actor, second.id)).status).toBe('IN_TRANSIT');
    expect((await trips.get(f.actor, tripId)).status).toBe('IN_PROGRESS');
  });
  it('paginates within the tenant', async () => {
    await loads.create(f.actor, loadInput(f.customer.id));
    const page = await loads.list(f.actor, { ...new PageQuery(), pageSize: 1 });
    expect(page.meta).toMatchObject({ total: 1, pageSize: 1, totalPages: 1 });
    expect(page.data).toHaveLength(1);
  });
});
