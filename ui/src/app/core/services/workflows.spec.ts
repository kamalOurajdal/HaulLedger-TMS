import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiClient } from '../../data-access/http/api-client';
import { LoadsService } from '../../features/loads/loads.service';
import { PaymentsService } from '../../features/payments/payments.service';
import { SettlementsService } from '../../features/settlements/settlements.service';
import { TripsService } from '../../features/trips/trips.service';
import { AuthStore } from '../auth/auth-store';
import { ActionsService } from './actions.service';
// Domain transitions now live in the API integration suite. These tests cover the
// frontend boundary: source IDs, decimal payloads, errors, and server previews.
describe('connected frontend workflows', () => {
  let loads: LoadsService;
  let trips: TripsService;
  let settlements: SettlementsService;
  let payments: PaymentsService;
  let repo: {
    command: ReturnType<typeof vi.fn>;
    read: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
  };
  beforeEach(() => {
    repo = {
      command: vi.fn().mockResolvedValue({ id: 'saved' }),
      read: vi.fn(),
      get: vi.fn(() => of({ data: [], meta: { page: 1, pageSize: 10, total: 0, totalPages: 0 } })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiClient, useValue: repo },
        {
          provide: AuthStore,
          useValue: { company: signal({ id: 'company-1' }), user: signal({ role: 'OWNER' }) },
        },
        { provide: ActionsService, useValue: { finish: vi.fn(), dirtyCheck: () => false } },
      ],
    });
    loads = TestBed.inject(LoadsService);
    trips = TestBed.inject(TripsService);
    settlements = TestBed.inject(SettlementsService);
    payments = TestBed.inject(PaymentsService);
  });
  it('awaits server-created load identities and sends decimal rates', async () => {
    repo.command.mockResolvedValue({ id: 'load-1', loadNumber: 'L-201', rate: '2500.00' });
    const load = await loads.createLoad({
      customerId: 'customer-1',
      rate: '2500.00',
      equipmentRequired: 'DRY_VAN',
      stops: [
        { type: 'PICKUP', city: 'Chicago', state: 'IL' },
        { type: 'DELIVERY', city: 'Detroit', state: 'MI' },
      ],
    });
    expect(load.id).toBe('load-1');
    expect(load.rate).toBe('2500.00');
    expect(repo.command).toHaveBeenCalledWith(
      'POST',
      'loads',
      expect.objectContaining({ rate: '2500.00', customerId: 'customer-1' }),
    );
  });
  it('sends trip transitions and propagates server validation errors', async () => {
    await trips.setTripStatus('trip-1', 'COMPLETED');
    expect(repo.command).toHaveBeenCalledWith('PATCH', 'trips/trip-1', { status: 'COMPLETED' });
    repo.command.mockRejectedValueOnce(new Error('Trip is closed'));
    await expect(trips.setTripStatus('trip-1', 'IN_PROGRESS')).rejects.toThrow('Trip is closed');
  });
  it('dispatches and reorders through explicit backend workflows', async () => {
    await loads.dispatchLoadToTrip('load-1', 'trip-1');
    expect(repo.command).toHaveBeenCalledWith('POST', 'loads/load-1/dispatch', {
      tripId: 'trip-1',
    });
    await trips.reorderTripStops('trip-1', ['stop-2', 'stop-1']);
    expect(repo.command).toHaveBeenLastCalledWith('PATCH', 'trips/trip-1/stops/reorder', {
      stopIds: ['stop-2', 'stop-1'],
    });
  });
  it('uses the server settlement preview and retains per diem source IDs', async () => {
    const lines = [
      {
        type: 'PER_DIEM' as const,
        perDiemId: 'per-diem-1',
        description: 'Oct 20 · T-208',
        amount: '60',
      },
    ];
    repo.read.mockResolvedValue({ lines });
    const preview = await settlements.preview({
      driverId: 'driver-1',
      dateFrom: '2026-10-20',
      dateTo: '2026-10-23',
    });
    await settlements.create({
      driverId: 'driver-1',
      periodStart: '2026-10-20',
      periodEnd: '2026-10-23',
      lines: preview.lines,
    });
    expect(repo.command).toHaveBeenCalledWith(
      'POST',
      'settlements',
      expect.objectContaining({ driverId: 'driver-1', lines }),
    );
  });
  it('keeps settlement preview failures visible and does not create a partial settlement', async () => {
    repo.read.mockRejectedValue(new Error('Unable to preview'));
    await expect(
      settlements.preview({ driverId: 'driver-1', dateFrom: '2026-10-20', dateTo: '2026-10-23' }),
    ).rejects.toThrow('Unable to preview');
    expect(repo.command).not.toHaveBeenCalled();
  });
  it('records invoice payments with decimal amounts and propagates rejection', async () => {
    await payments.recordPayment('invoice-1', {
      amount: '1000.00',
      method: 'ACH',
      paymentDate: '2026-10-20T00:00:00.000Z',
    });
    expect(repo.command).toHaveBeenCalledWith(
      'POST',
      'invoices/invoice-1/payments',
      expect.objectContaining({ amount: '1000.00', method: 'ACH' }),
    );
    repo.command.mockRejectedValueOnce(new Error('Payment exceeds balance'));
    await expect(
      payments.recordPayment('invoice-1', {
        amount: '1501.00',
        paymentDate: '2026-10-20T00:00:00.000Z',
      }),
    ).rejects.toThrow('Payment exceeds balance');
  });
  it('settles only through the settlement endpoints', async () => {
    await settlements.approveSettlement('settlement-1');
    expect(repo.command).toHaveBeenCalledWith('POST', 'settlements/settlement-1/approve', {});
    await settlements.paySettlement('settlement-1');
    expect(repo.command).toHaveBeenLastCalledWith(
      'POST',
      'settlements/settlement-1/pay',
      expect.objectContaining({ paidDate: expect.any(String) }),
    );
  });
});
