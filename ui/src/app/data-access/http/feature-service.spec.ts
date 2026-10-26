import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { DriversService } from '../../features/drivers/drivers.service';
import { LoadsService } from '../../features/loads/loads.service';
import { PaymentsService } from '../../features/payments/payments.service';
import { TrucksService } from '../../features/trucks/trucks.service';
import { ActiveResource } from './active-resource';
import { ApiClient } from './api-client';
import { ApiRecord } from './api-types';

const page = (data: ApiRecord[] = []) => ({
  data,
  meta: { page: 1, pageSize: 10, total: data.length, totalPages: 1 },
});
const load = (id: string) => ({
  id,
  loadNumber: id.toUpperCase(),
  customerId: 'customer-1',
  rate: '1200.50',
  status: 'AVAILABLE',
});
const detail = (id: string) => ({ data: load(id), related: {}, financials: {} });

describe('feature service ownership', () => {
  let api: {
    get: ReturnType<typeof vi.fn>;
    read: ReturnType<typeof vi.fn>;
    command: ReturnType<typeof vi.fn>;
  };
  const company = signal<{ id: string } | null>({ id: 'company-1' });

  beforeEach(() => {
    company.set({ id: 'company-1' });
    api = { get: vi.fn(() => of(page())), read: vi.fn(), command: vi.fn().mockResolvedValue({}) };
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiClient, useValue: api },
        { provide: AuthStore, useValue: { company, user: signal({ role: 'OWNER' }) } },
        { provide: MessageService, useValue: { add: vi.fn() } },
        { provide: ConfirmationService, useValue: { confirm: vi.fn() } },
      ],
    });
  });

  it('keeps each feature list and detail independent, including selector searches', async () => {
    const loads = TestBed.inject(LoadsService),
      drivers = TestBed.inject(DriversService);
    api.get.mockReturnValueOnce(of(page([load('load-1')])));
    await loads.loadList({ status: 'AVAILABLE', page: 2 });
    api.read.mockResolvedValueOnce(detail('load-2'));
    await loads.get('load-2');
    api.get.mockReturnValueOnce(of(page([{ id: 'driver-1', firstName: 'Pat', lastName: 'Lee' }])));
    await drivers.loadList();
    api.read.mockResolvedValueOnce(page([load('option-1')]));
    await loads.repository.options('loads', 'option');
    expect(loads.list().map((row) => row.id)).toEqual(['load-1']);
    expect(loads.list()[0].rate).toBe('1200.50');
    expect(loads.detail()?.id).toBe('load-2');
    expect(drivers.list()[0]).toEqual({ id: 'driver-1', firstName: 'Pat', lastName: 'Lee' });
    expect(drivers.detail()).toBeNull();
    expect(loads.repository.query()).toEqual({ status: 'AVAILABLE', page: 2 });
  });

  it('ignores an older detail response that completes after a newer request', async () => {
    const loads = TestBed.inject(LoadsService);
    let finishOld!: (value: ReturnType<typeof detail>) => void;
    api.read
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishOld = resolve;
        }),
      )
      .mockResolvedValueOnce(detail('new'));
    const old = loads.get('old');
    await loads.get('new');
    finishOld(detail('old'));
    await old;
    expect(loads.detail()?.id).toBe('new');
    expect(loads.repository.loading()).toBe(false);
  });

  it('preserves API decimals, nulls, dates, and included relationships in list and detail', async () => {
    const loads = TestBed.inject(LoadsService);
    const raw = {
      ...load('load-1'),
      weightLb: '40000.125',
      notes: null,
      createdAt: '2026-10-20T13:45:00.000Z',
      loadStop_load: [{ id: 'stop-1', loadId: 'load-1', appointmentStart: null, sequence: 1 }],
    };
    api.get.mockReturnValueOnce(of(page([raw])));
    await loads.loadList();
    api.read.mockResolvedValueOnce({ data: raw, related: {}, financials: {} });
    await loads.get('load-1');
    expect(loads.list()[0]).toEqual(raw);
    expect(loads.detail()).toEqual(raw);
    expect(loads.repository.all('loadStops')[0]).toEqual(raw.loadStop_load[0]);
  });

  it('passes update inputs through unchanged, including explicit null clears', async () => {
    const trucks = TestBed.inject(TrucksService);
    const input = { odometer: '123456.789', registrationExpiration: null };
    await trucks.update('truck-1', input);
    expect(api.command).toHaveBeenCalledWith('PATCH', 'trucks/truck-1', input);
    expect(api.command.mock.calls[0][2]).toBe(input);
  });

  it('updates the retained detail when saving from a list refreshes that record', async () => {
    const loads = TestBed.inject(LoadsService);
    api.get.mockReturnValueOnce(of(page([load('load-1')])));
    await loads.loadList();
    api.read.mockResolvedValueOnce(detail('load-1'));
    await loads.get('load-1');
    const updated = { ...load('load-1'), rate: '1600.00' };
    api.command.mockResolvedValueOnce(updated);
    api.get.mockReturnValueOnce(of(page([updated])));
    await loads.update('load-1', { rate: '1600.00' });
    expect(loads.list()[0].rate).toBe('1600.00');
    expect(loads.detail()?.rate).toBe('1600.00');
  });

  it('clears a missing detail and reports its error without losing the list', async () => {
    const loads = TestBed.inject(LoadsService);
    api.get.mockReturnValueOnce(of(page([load('load-1')])));
    await loads.loadList();
    api.read.mockRejectedValueOnce(Object.assign(new Error('Load not found'), { status: 404 }));
    await expect(loads.get('missing')).rejects.toThrow('Load not found');
    expect(loads.detail()).toBeNull();
    expect(loads.list()).toHaveLength(1);
    expect(loads.repository.notFound()).toBe(true);
    expect(loads.repository.loading()).toBe(false);
  });

  it('clears all feature state on a company change and rejects late responses', async () => {
    const loads = TestBed.inject(LoadsService),
      drivers = TestBed.inject(DriversService);
    api.get.mockReturnValueOnce(of(page([load('load-1')])));
    await loads.loadList();
    let finish!: (value: ReturnType<typeof detail>) => void;
    api.read.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const pending = loads.get('old-company');
    TestBed.tick();
    company.set({ id: 'company-2' });
    TestBed.tick();
    finish(detail('old-company'));
    await pending;
    expect(loads.list()).toEqual([]);
    expect(loads.detail()).toBeNull();
    expect(drivers.list()).toEqual([]);
    expect(loads.repository.all('loads')).toEqual([]);
  });

  it('refreshes the active page after a command from another feature, retaining its filters', async () => {
    const loads = TestBed.inject(LoadsService),
      payments = TestBed.inject(PaymentsService);
    await loads.loadList({ status: 'DELIVERED', page: 3 });
    TestBed.inject(ActiveResource).current.set(loads.repository);
    api.get.mockClear();
    await payments.recordPayment('invoice-1', {
      amount: '200.00',
      paymentDate: '2026-10-20T00:00:00.000Z',
    });
    expect(api.command).toHaveBeenCalledWith(
      'POST',
      'invoices/invoice-1/payments',
      expect.objectContaining({ amount: '200.00' }),
    );
    expect(api.get).toHaveBeenCalledWith('workspace/loads', { status: 'DELIVERED', page: 3 });
    expect(api.get).toHaveBeenCalledWith('workspace/payments', {});
  });

  it('prepares an edit form in its owning service without changing the open page', async () => {
    const trucks = TestBed.inject(TrucksService),
      loads = TestBed.inject(LoadsService);
    await trucks.loadList({ page: 4 });
    TestBed.inject(ActiveResource).current.set(trucks.repository);
    api.read.mockImplementation(async (url: string) =>
      url === 'workspace/loads/load-1' ? detail('load-1') : page(),
    );
    const actions = TestBed.inject(ActionsService);
    await actions.open('Edit Load', 'load-1');
    expect(actions.visible()).toBe(true);
    expect(loads.detail()?.id).toBe('load-1');
    expect(trucks.repository.query()).toEqual({ page: 4 });
    expect(TestBed.inject(ActiveResource).current()).toBe(trucks.repository);
  });

  it('removes a trip load using the supplied trip identity without relying on the loads cache', async () => {
    const loads = TestBed.inject(LoadsService);
    expect(loads.list()).toEqual([]);
    await loads.removeLoadFromTrip('load-1', 'trip-1');
    expect(api.command).toHaveBeenCalledWith('DELETE', 'trips/trip-1/loads/load-1', undefined);
  });
});
