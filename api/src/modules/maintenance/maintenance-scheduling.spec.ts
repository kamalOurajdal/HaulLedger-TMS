import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../database/audit.service.js';
import type { Transaction } from '../../database/prisma.service.js';
import type { MaintenanceRecord } from '../../generated/prisma/client.js';
import { decimal } from '../../common/domain/money.js';
import type { Actor } from '../auth/actor.js';
import { syncMaintenanceSchedule } from './maintenance-scheduling.js';
import { MaintenanceService } from './maintenance.service.js';
import type { PrismaService } from '../../database/prisma.service.js';
import type { ExpensesService } from '../expenses/expenses.service.js';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  CreateMaintenanceDto,
  UpdateMaintenanceDto,
} from './maintenance.dto.js';

const actor: Actor = { id: 'user-1', companyId: 'company-1', role: 'OWNER' };
const service = {
  serviceType: 'Oil change',
  serviceDate: new Date('2026-11-04'),
  truckId: 'truck-1',
  odometer: '100000.50',
};
const schedule = {
  id: 'schedule-1',
  companyId: actor.companyId,
  truckId: 'truck-1',
  trailerId: null,
  serviceType: 'Oil change',
  status: 'ACTIVE',
  intervalMiles: 25000,
  intervalValue: 180,
  nextDueMileage: decimal('100000'),
  nextDueDate: new Date('2026-11-04'),
};
const previous: MaintenanceRecord = {
  intervalUnit: 'DAYS',
  ...service,
  id: 'record-1',
  companyId: actor.companyId,
  scheduleId: schedule.id,
  trailerId: null,
  nextDueMiles: decimal('125000.50'),
  nextDueDate: new Date('2027-05-03'),
  intervalMiles: 25000,
  intervalValue: 180,
  odometer: decimal(service.odometer),
  vendorId: null,
  description: null,
  deletedAt: null,
  deletedByUserId: null,
  createdAt: new Date('2026-11-04'),
  updatedAt: new Date('2026-11-04'),
};

function setup(existing: object | null = null, latest: object | null = null) {
  const tx = {
    maintenanceSchedule: {
      findFirst: vi.fn().mockResolvedValue(existing),
      create: vi.fn(async ({ data }) => ({ ...data, id: 'schedule-new' })),
      update: vi.fn(async ({ data }) => ({ ...data, id: 'schedule-1' })),
    },
    maintenanceRecord: { findFirst: vi.fn().mockResolvedValue(latest) },
  };
  const audit = { write: vi.fn() };
  return {
    tx,
    audit,
    sync: (
      input: Parameters<typeof syncMaintenanceSchedule>[3],
      old?: MaintenanceRecord,
    ) =>
      syncMaintenanceSchedule(
        tx as unknown as Transaction,
        audit as unknown as AuditService,
        actor,
        input,
        old,
      ),
  };
}

describe('maintenance reminders', () => {
  it('does not create a schedule when no due fields or intervals are supplied', async () => {
    const { sync, tx } = setup();
    expect(await sync(service)).toEqual({});
    expect(tx.maintenanceSchedule.create).not.toHaveBeenCalled();
  });

  it.each([
    { nextDueMiles: '125000.50' },
    { nextDueDate: new Date('2027-05-04') },
    { nextDueMiles: '125000.50', nextDueDate: new Date('2027-05-04') },
  ])('creates a one-time reminder from %o', async (due) => {
    const { sync, tx, audit } = setup();
    expect(await sync({ ...service, ...due })).toMatchObject({
      scheduleId: 'schedule-new',
    });
    expect(tx.maintenanceSchedule.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        companyId: actor.companyId,
        truckId: service.truckId,
        status: 'ACTIVE',
        intervalMiles: null,
        intervalValue: null,
        nextDueMileage: due.nextDueMiles ? decimal(due.nextDueMiles) : null,
        nextDueDate: due.nextDueDate ?? null,
      }),
    });
    expect(audit.write).toHaveBeenCalledOnce();
  });

  it('derives recurring due values from the service odometer and UTC date', async () => {
    const { sync } = setup();
    const result = await sync({
      ...service,
      serviceDate: new Date('2028-02-28'),
      intervalMiles: 25000,
      intervalValue: 2,
    });
    expect(result).toMatchObject({
      nextDueMiles: decimal('125000.50'),
      nextDueDate: new Date('2028-03-01'),
    });
  });

  it('reuses the selected schedule and advances its existing intervals', async () => {
    const { sync, tx } = setup(schedule);
    const result = await sync({ ...service, scheduleId: schedule.id });
    expect(result).toMatchObject({
      scheduleId: schedule.id,
      nextDueMiles: decimal('125000.50'),
      nextDueDate: new Date('2027-05-03'),
    });
    expect(tx.maintenanceSchedule.create).not.toHaveBeenCalled();
    expect(tx.maintenanceSchedule.findFirst).toHaveBeenCalledWith({
      where: { companyId: actor.companyId, id: schedule.id },
    });
    expect(tx.maintenanceSchedule.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          companyId_id: { companyId: actor.companyId, id: schedule.id },
        },
      }),
    );
  });

  it('uses explicit next due values instead of calculated recurrence', async () => {
    const { sync } = setup(schedule);
    expect(
      await sync({
        ...service,
        scheduleId: schedule.id,
        nextDueMiles: '130000',
        nextDueDate: new Date('2027-06-01'),
      }),
    ).toMatchObject({
      nextDueMiles: decimal('130000'),
      nextDueDate: new Date('2027-06-01'),
    });
  });

  it('requires an odometer for mileage recurrence unless a due mileage is supplied', async () => {
    const { sync, tx } = setup();
    await expect(
      sync({ ...service, odometer: undefined, intervalMiles: 5000 }),
    ).rejects.toThrow('service odometer');
    expect(tx.maintenanceSchedule.create).not.toHaveBeenCalled();
    await expect(
      sync({
        ...service,
        odometer: undefined,
        intervalMiles: 5000,
        nextDueMiles: '110000',
      }),
    ).resolves.toMatchObject({ scheduleId: 'schedule-new' });
  });

  it('deactivates a completed one-time schedule when no further reminder is entered', async () => {
    const { sync, tx } = setup({
      ...schedule,
      intervalValue: null,
      intervalMiles: null,
    });
    await sync({ ...service, scheduleId: schedule.id });
    expect(tx.maintenanceSchedule.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'INACTIVE',
          nextDueMileage: null,
          nextDueDate: null,
        }),
      }),
    );
  });

  it('updates the linked reminder when its due fields are edited without duplicating it', async () => {
    const { sync, tx } = setup(schedule, previous);
    await sync({ ...previous, nextDueMiles: '140000' }, previous);
    expect(tx.maintenanceSchedule.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ nextDueMileage: decimal('140000') }),
      }),
    );
    expect(tx.maintenanceSchedule.create).not.toHaveBeenCalled();
  });

  it('deactivates the reminder when both due fields are cleared on edit', async () => {
    const { sync, tx } = setup(schedule, previous);
    await sync(
      { ...previous, nextDueMiles: null, nextDueDate: null },
      previous,
    );
    expect(tx.maintenanceSchedule.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'INACTIVE' }),
      }),
    );
  });

  it('does not overwrite a newer reminder when an older record is saved with unchanged scheduling fields', async () => {
    const { sync, tx } = setup(schedule, { ...previous, id: 'newer' });
    expect(
      await sync({ ...previous, nextDueMiles: '125000.500' }, previous),
    ).toEqual({});
    expect(tx.maintenanceSchedule.update).not.toHaveBeenCalled();
    await expect(
      sync({ ...previous, nextDueMiles: '140000' }, previous),
    ).rejects.toThrow('newer service');
  });

  it('creates a reminder when recurrence is added to an existing unlinked service', async () => {
    const { sync } = setup();
    const old = {
      ...previous,
      scheduleId: null,
      nextDueMiles: null,
      nextDueDate: null,
    };
    expect(await sync(old, old)).toMatchObject({
      scheduleId: 'schedule-new',
      nextDueMiles: decimal('125000.50'),
    });
  });

  it('rejects missing or tenant-foreign schedules before writing', async () => {
    const { sync, tx } = setup();
    await expect(
      sync({ ...service, scheduleId: 'foreign' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(tx.maintenanceSchedule.create).not.toHaveBeenCalled();
  });

  it('rejects a different vehicle, inactive schedule, or service predating the latest one', async () => {
    await expect(
      setup(schedule).sync({
        ...service,
        truckId: 'other',
        scheduleId: schedule.id,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_ASSOCIATION' });
    await expect(
      setup({ ...schedule, status: 'INACTIVE' }).sync({
        ...service,
        scheduleId: schedule.id,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE' });
    await expect(
      setup(schedule, {
        ...previous,
        serviceDate: new Date('2026-12-01'),
      }).sync({ ...service, scheduleId: schedule.id }),
    ).rejects.toThrow('cannot precede');
  });
});

describe('maintenance schedule save transaction', () => {
  function setupService() {
    let saved: Record<string, unknown> | null = null;
    let savedSchedule: Record<string, unknown> | null = null;
    const context = setup();
    const tx = {
      ...context.tx,
      truck: { findFirst: vi.fn().mockResolvedValue({ id: service.truckId }) },
      maintenanceRecord: {
        findFirst: vi.fn(async () => saved),
        create: vi.fn(
          async ({ data }) =>
            (saved = {
              ...previous,
              scheduleId: null,
              intervalValue: null,
              intervalMiles: null,
              nextDueMiles: null,
              nextDueDate: null,
              ...data,
              expenses: [],
            }),
        ),
        update: vi.fn(async ({ data }) => (saved = { ...saved, ...data })),
      },
      maintenanceSchedule: {
        ...context.tx.maintenanceSchedule,
        findFirst: vi.fn(async () => savedSchedule),
        create: vi.fn(
          async ({ data }) => (savedSchedule = { ...data, id: 'schedule-new' }),
        ),
        update: vi.fn(
          async ({ data }) => (savedSchedule = { ...savedSchedule, ...data }),
        ),
      },
    };
    const db = {
      transaction: vi.fn((work: (tx: Transaction) => Promise<unknown>) =>
        work(tx as unknown as Transaction),
      ),
    };
    const api = new MaintenanceService(
      db as unknown as PrismaService,
      {} as ExpensesService,
      context.audit as unknown as AuditService,
    );
    return { api, tx, db };
  }

  it('persists the schedule link with the service and reuses it on edit', async () => {
    const { api, tx, db } = setupService();
    const created = await api.create(actor, {
      ...service,
      nextDueMiles: '125000',
    });
    expect(created).toMatchObject({
      scheduleId: 'schedule-new',
      nextDueMiles: decimal('125000'),
    });
    expect(db.transaction).toHaveBeenCalledOnce();
    const updated = await api.update(actor, previous.id, {
      nextDueMiles: '130000',
    });
    expect(updated).toMatchObject({
      scheduleId: 'schedule-new',
      nextDueMiles: decimal('130000'),
    });
    expect(tx.maintenanceSchedule.create).toHaveBeenCalledOnce();
    expect(tx.maintenanceSchedule.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ nextDueMileage: decimal('130000') }),
      }),
    );
  });

  it('accepts a standalone date-only schedule through the existing schedule API', async () => {
    const { api, tx } = setupService();
    await api.createSchedule(actor, {
      truckId: service.truckId,
      serviceType: service.serviceType,
      nextDueDate: new Date('2027-05-04'),
    });
    expect(tx.maintenanceSchedule.create).toHaveBeenCalledOnce();
    await expect(
      api.createSchedule(actor, {
        truckId: service.truckId,
        serviceType: service.serviceType,
      }),
    ).rejects.toThrow('requires a next due');
  });

  it('supports clearing inherited intervals when logging a service', async () => {
    const { sync, tx } = setup(schedule);
    await sync({
      ...service,
      scheduleId: schedule.id,
      intervalValue: null,
      intervalMiles: null,
    });
    expect(tx.maintenanceSchedule.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          intervalValue: null,
          intervalMiles: null,
          status: 'INACTIVE',
        }),
      }),
    );
    const dto = plainToInstance(CreateMaintenanceDto, {
      serviceType: service.serviceType,
      serviceDate: '2026-11-04',
      intervalMiles: null,
      intervalValue: null,
    });
    expect(await validate(dto)).toEqual([]);
    expect(
      await validate(
        plainToInstance(UpdateMaintenanceDto, {
          intervalMiles: null,
          intervalValue: null,
          nextDueMiles: null,
          nextDueDate: null,
        }),
      ),
    ).toEqual([]);
  });

  it.each([0, -1, 1.5])(
    'rejects an invalid repeat interval (%s)',
    async (intervalValue) => {
      const dto = plainToInstance(CreateMaintenanceDto, {
        serviceType: service.serviceType,
        serviceDate: '2026-11-04',
        intervalValue,
      });
      expect(
        (await validate(dto)).some(
          (error) => error.property === 'intervalValue',
        ),
      ).toBe(true);
    },
  );
});
