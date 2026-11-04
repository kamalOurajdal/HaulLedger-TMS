import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { AuthStore } from '../core/auth/auth-store';
import { ActionsService } from '../core/services/actions.service';
import { ApiClient } from '../data-access/http/api-client';
import { actionLink, actionLoad, actionTrip } from '../testing/action-records';
import { LoadAction } from './loads/load-actions';
import { LoadDetail } from './loads/load-details/load-detail';
import { LoadStatus } from './loads/loads.models';
import { TripAction } from './trips/trip-actions';
import { TripDetail } from './trips/trip-detail/trip-detail';
import { TripForm } from './trips/trip-form/trip-form';
import { TripLoadStatus, TripStatus } from './trips/trips.models';

describe('resource action integration', () => {
  let trip = actionTrip();
  let load = actionLoad();
  let api: {
    get: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
    patch: ReturnType<typeof vi.fn>;
  };
  beforeEach(() => {
    trip = actionTrip();
    load = actionLoad();
    api = {
      get: vi.fn((path: string) => of({ data: path.startsWith('loads/') ? load : trip })),
      post: vi.fn(() => of({})),
      patch: vi.fn(() => of({})),
    };
    const params = convertToParamMap({ id: 'record-1' });
    TestBed.configureTestingModule({
      providers: [
        ConfirmationService,
        MessageService,
        { provide: ApiClient, useValue: api },
        {
          provide: AuthStore,
          useValue: { company: signal({ id: 'company-1' }), user: signal({ role: 'OWNER' }) },
        },
        { provide: Router, useValue: { navigate: vi.fn(), url: '/loads/record-1' } },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(params), snapshot: { paramMap: params } },
        },
      ],
    });
  });
  it('refreshes the load detail and recomputes available actions after delivery', async () => {
    load = actionLoad({
      status: LoadStatus.IN_TRANSIT,
      assignment: actionLink({
        status: TripLoadStatus.IN_PROGRESS,
        trip: actionTrip({ status: TripStatus.IN_PROGRESS }),
      }),
    });
    const screen = TestBed.runInInjectionContext(() => new LoadDetail());
    TestBed.tick();
    expect(screen.action(LoadAction.MARK_DELIVERED)).toBeDefined();
    const confirmation = vi.spyOn(TestBed.inject(ConfirmationService), 'confirm');
    screen.deliver();
    load = actionLoad({
      status: LoadStatus.DELIVERED,
      canInvoice: true,
      assignment: actionLink({ status: TripLoadStatus.COMPLETED }),
    });
    await confirmation.mock.calls[0][0].accept?.();
    TestBed.tick();
    expect(api.get.mock.calls.filter(([path]) => path === 'loads/record-1')).toHaveLength(2);
    expect(screen.action(LoadAction.MARK_DELIVERED)).toBeUndefined();
    expect(screen.action(LoadAction.CREATE_INVOICE)).toBeDefined();
    expect(screen.action(LoadAction.CANCEL)).toBeUndefined();
  });
  it('refreshes trip policies after a saved transition and removes finalized transitions', () => {
    const screen = TestBed.runInInjectionContext(() => new TripDetail());
    TestBed.tick();
    expect(screen.action(TripAction.START)).toBeDefined();
    trip = actionTrip({ status: TripStatus.COMPLETED });
    TestBed.inject(ActionsService).saved.next();
    TestBed.tick();
    for (const id of [
      TripAction.EDIT,
      TripAction.START,
      TripAction.DISPATCH,
      TripAction.CANCEL,
      TripAction.ADD_LOAD,
      TripAction.ASSIGN_DRIVER,
    ])
      expect(screen.action(id)).toBeUndefined();
  });
  it('hydrates the existing trip form and saves asset assignment through the update endpoint', async () => {
    await TestBed.inject(ActionsService).open('Edit Trip', trip.id);
    const form = TestBed.runInInjectionContext(() => new TripForm());
    TestBed.tick();
    expect(form.form.controls.driverId.value).toBe('driver-1');
    form.form.controls.driverId.setValue('driver-2');
    await form.save();
    expect(api.patch).toHaveBeenCalledWith(
      'trips/trip-1',
      expect.objectContaining({ driverId: 'driver-2', truckId: 'truck-1' }),
    );
    expect(api.post).not.toHaveBeenCalled();
  });
  it('saves only notes once a trip has started and rejects editing a finalized trip', async () => {
    trip = actionTrip({ status: TripStatus.IN_PROGRESS });
    await TestBed.inject(ActionsService).open('Edit Trip', trip.id);
    const form = TestBed.runInInjectionContext(() => new TripForm());
    TestBed.tick();
    expect(form.form.controls.driverId.disabled).toBe(true);
    form.form.controls.notes.setValue('Updated notes');
    await form.save();
    expect(api.patch).toHaveBeenCalledExactlyOnceWith('trips/trip-1', { notes: 'Updated notes' });
    trip = actionTrip({ status: TripStatus.COMPLETED });
    const closedForm = TestBed.runInInjectionContext(() => new TripForm());
    TestBed.tick();
    await closedForm.save();
    expect(api.patch).toHaveBeenCalledOnce();
    expect(closedForm.wizard.error).toContain('no longer be edited');
  });
});
