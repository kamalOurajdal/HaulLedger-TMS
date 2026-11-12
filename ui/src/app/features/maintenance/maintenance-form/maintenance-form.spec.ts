import { provideFormDialog } from '../../../testing/form-dialog';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { ApiClient } from '../../../data-access/http/api-client';
import { ExpenseCategoriesService } from '../../expense-categories/expense-categories.service';
import { MaintenanceService } from '../maintenance.service';
import { MaintenanceForm } from './maintenance-form';

describe('maintenance schedule form', () => {
  const schedule = {
    id: 'schedule-1',
    status: 'ACTIVE',
    serviceType: 'Oil change',
    truckId: 'truck-1',
    truck: { id: 'truck-1', unitNumber: 'T01', currentOdometer: '100000' },
    intervalMiles: 25000,
    intervalValue: 180,
    nextDueMileage: '99000',
    nextDueDate: '2026-10-01',
  };
  const record = {
    id: 'record-1',
    scheduleId: schedule.id,
    truckId: 'truck-1',
    serviceType: 'Oil change',
    serviceDate: '2026-11-04',
    odometer: '100000',
    nextDueMiles: '125000',
    nextDueDate: '2027-05-03',
    intervalMiles: 25000,
    intervalValue: 180,
    expenses: [],
  };
  let actions: {
    title: ReturnType<typeof signal<string>>;
    values: Record<string, string>;
    context: string;
    finish: ReturnType<typeof vi.fn>;
  };
  let service: {
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    getSchedule: ReturnType<typeof vi.fn>;
  };
  beforeEach(() => {
    actions = {
      title: signal('Add Maintenance'),
      values: {},
      context: '',
      finish: vi.fn().mockResolvedValue(undefined),
    };
    service = {
      create: vi.fn(() => of({})),
      update: vi.fn(() => of({})),
      get: vi.fn(() => of(record)),
      getSchedule: vi.fn(() => of(schedule)),
    };
    TestBed.configureTestingModule({
      providers: [
        ...provideFormDialog(false),
        { provide: ActionsService, useValue: actions },
        { provide: AuthStore, useValue: { company: signal({ id: 'company-1' }) } },
        { provide: MaintenanceService, useValue: service },
        { provide: ExpenseCategoriesService, useValue: { list: () => of({ data: [] }) } },
        { provide: ApiClient, useValue: { get: () => of({ data: [] }) } },
      ],
    });
  });
  async function load() {
    const form = TestBed.runInInjectionContext(() => new MaintenanceForm());
    await vi.waitFor(() => expect(form.loading()).toBe(false));
    expect(form.loadError()).toBe('');
    return form;
  }

  it('sends the next due fields when creating a one-time reminder', async () => {
    const form = await load();
    form.form.patchValue({
      truckId: 'truck-1',
      serviceType: 'Oil change',
      scheduleEnabled: true,
      planning: { nextDueMiles: 125000, nextDueDate: new Date(2027, 4, 4) },
    });
    await form.save();
    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({
        nextDueMiles: '125000.00',
        nextDueDate: '2027-05-04T00:00:00.000Z',
      }),
    );
    expect(service.create.mock.calls[0][0].intervalValue).toBeUndefined();
    expect(actions.finish).toHaveBeenCalled();
  });

  it('loads the selected schedule and sends its identity and intervals without reusing old due thresholds', async () => {
    actions.values = { scheduleId: schedule.id };
    const form = await load();
    expect(service.getSchedule).toHaveBeenCalledExactlyOnceWith(schedule.id);
    expect(form.form.getRawValue()).toMatchObject({
      truckId: schedule.truckId,
      odometer: 100000,
      scheduleEnabled: true,
      planning: { intervalMiles: 25000, intervalValue: 180, nextDueMiles: null, nextDueDate: null },
    });
    await form.save();
    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({
        scheduleId: schedule.id,
        odometer: '100000.00',
        intervalMiles: 25000,
        intervalValue: 180,
      }),
    );
    expect(service.create.mock.calls[0][0].nextDueMiles).toBeUndefined();
    expect(service.create.mock.calls[0][0].nextDueDate).toBeUndefined();
  });

  it('preserves interval values on edit and sends null when the reminder is cleared', async () => {
    actions.title.set('Edit Maintenance');
    actions.context = record.id;
    const form = await load();
    expect(form.planning.controls.intervalValue.value).toBe(180);
    form.form.controls.scheduleEnabled.setValue(false);
    await form.save();
    expect(service.update).toHaveBeenCalledWith(
      record.id,
      expect.objectContaining({
        nextDueMiles: null,
        nextDueDate: null,
        intervalMiles: null,
        intervalValue: null,
      }),
    );
    expect(service.update.mock.calls[0][1].scheduleId).toBeUndefined();
  });

  it('does not submit a fractional or negative repeat interval', async () => {
    const form = await load();
    form.form.patchValue({
      truckId: 'truck-1',
      serviceType: 'Oil change',
      scheduleEnabled: true,
      planning: { intervalMiles: 1.5, intervalValue: -1 },
    });
    await form.save();
    expect(service.create).not.toHaveBeenCalled();
    expect(form.wizard.error).toBeTruthy();
  });
  it('sends explicit null intervals when recurrence is cleared while logging service', async () => {
    actions.values = { scheduleId: schedule.id };
    const form = await load();
    form.form.controls.scheduleEnabled.setValue(false);
    await form.save();
    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({
        scheduleId: schedule.id,
        intervalValue: null,
        intervalMiles: null,
      }),
    );
  });
});
