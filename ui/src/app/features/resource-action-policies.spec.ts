import { actionLink, actionLoad, actionTrip } from '../testing/action-records';
import {
  LoadAction,
  loadActionDefinitions,
  canEditLoad,
  canAssignLoad,
  canRemoveLoad,
  canDeliverLoad,
  canInvoiceLoad,
} from './loads/load-actions';
import { LoadStatus } from './loads/loads.models';
import {
  TripAction,
  tripActionDefinitions,
  canStartTrip,
  canCompleteTrip,
  removableTripLoads,
} from './trips/trip-actions';
import { TripLoadStatus, TripStatus } from './trips/trips.models';
import { invoices, invoiceLines } from '../testing/records';
import { InvoiceStatus } from './invoices/invoices.models';

describe('load action policies', () => {
  it.each(Object.values(LoadStatus))('limits transitions for %s', (status) => {
    const load = actionLoad({ status, canInvoice: true });
    const visible = loadActionDefinitions
      .filter((action) => !action.visible || action.visible(load))
      .map((action) => action.id);
    expect(visible).toContain(LoadAction.VIEW);
    expect(visible).toContain(LoadAction.DUPLICATE);
    expect(visible.includes(LoadAction.EDIT)).toBe(
      [LoadStatus.DRAFT, LoadStatus.AVAILABLE].includes(status),
    );
    expect(visible.includes(LoadAction.ASSIGN)).toBe(
      [LoadStatus.DRAFT, LoadStatus.AVAILABLE, LoadStatus.DISPATCHED].includes(status),
    );
    expect(visible.includes(LoadAction.CREATE_INVOICE)).toBe(status === LoadStatus.DELIVERED);
    expect(visible).not.toContain(LoadAction.MARK_DELIVERED);
    expect(visible).not.toContain(LoadAction.UPLOAD_POD);
    expect(visible.includes(LoadAction.CANCEL)).toBe(
      ![LoadStatus.DELIVERED, LoadStatus.INVOICED, LoadStatus.PAID, LoadStatus.CANCELLED].includes(
        status,
      ),
    );
  });
  it.each(Object.values(TripLoadStatus))(
    'respects %s assignments and their parent trip',
    (status) => {
      const load = actionLoad({ assignment: actionLink({ status }) });
      expect(canAssignLoad(load)).toBe(
        [TripLoadStatus.REMOVED, TripLoadStatus.COMPLETED].includes(status),
      );
      expect(canEditLoad(load)).toBe(status === TripLoadStatus.REMOVED);
      expect(canRemoveLoad(load)).toBe(
        [TripLoadStatus.ASSIGNED, TripLoadStatus.DISPATCHED, TripLoadStatus.IN_PROGRESS].includes(
          status,
        ),
      );
      expect(canDeliverLoad(load)).toBe(false);
    },
  );
  it('only delivers in-progress assignments on an in-progress trip', () => {
    const assignment = actionLink({
      status: TripLoadStatus.IN_PROGRESS,
      trip: actionTrip({ status: TripStatus.IN_PROGRESS }),
    });
    expect(canDeliverLoad(actionLoad({ status: LoadStatus.IN_TRANSIT, assignment }))).toBe(true);
    expect(canRemoveLoad(actionLoad({ status: LoadStatus.IN_TRANSIT, assignment }))).toBe(false);
    expect(canDeliverLoad(actionLoad({ status: LoadStatus.DELIVERED, assignment }))).toBe(false);
    expect(
      canDeliverLoad(
        actionLoad({
          status: LoadStatus.IN_TRANSIT,
          assignment: { ...assignment, trip: undefined },
        }),
      ),
    ).toBe(false);
  });
  it('handles absent relationships, raw relationship arrays and execution history', () => {
    const cancelled = loadActionDefinitions.find((action) => action.id === LoadAction.CANCEL)!;
    expect(cancelled.visible?.(actionLoad({ lifecycle: undefined }))).toBe(true);
    expect(
      cancelled.visible?.(actionLoad({ lifecycle: { cancel: { allowed: false, reasons: [] } } })),
    ).toBe(false);
    expect(canRemoveLoad(actionLoad({ assignment: null, tripLoad_load: null }))).toBe(false);
    expect(canAssignLoad(actionLoad({ tripLoad_load: [actionLink()] }))).toBe(false);
    expect(
      canEditLoad(
        actionLoad({
          tripLoad_load: [
            actionLink({ status: TripLoadStatus.REMOVED, executionStartedAt: '2026-10-01' }),
          ],
        }),
      ),
    ).toBe(false);
    expect(canRemoveLoad(actionLoad({ assignment: actionLink({ tripId: '' }) }))).toBe(false);
  });
  it('requires backend invoice eligibility and rejects retained invoice relationships', () => {
    const load = actionLoad({ status: LoadStatus.DELIVERED, canInvoice: true });
    expect(canInvoiceLoad(load)).toBe(true);
    expect(canInvoiceLoad({ ...load, canInvoice: false })).toBe(false);
    expect(canInvoiceLoad({ ...load, canInvoice: undefined })).toBe(false);
    expect(canInvoiceLoad({ ...load, customerId: '' })).toBe(false);
    const line = { ...invoiceLines[0], invoice: { ...invoices[0], status: InvoiceStatus.DRAFT } };
    expect(canInvoiceLoad({ ...load, invoiceLineItem_load: [line] })).toBe(false);
  });
});

describe('trip action policies', () => {
  it.each(Object.values(TripStatus))('limits %s transitions', (status) => {
    const trip = actionTrip({ status, startDate: '2026-10-01', startOdometer: '0' });
    const visible = tripActionDefinitions
      .filter((action) => !action.visible || action.visible(trip))
      .map((action) => action.id);
    const planned = [TripStatus.PLANNED, TripStatus.DISPATCHED].includes(status);
    expect(visible).toContain(TripAction.VIEW);
    expect(visible.includes(TripAction.EDIT)).toBe(planned || status === TripStatus.IN_PROGRESS);
    for (const id of [
      TripAction.ASSIGN_DRIVER,
      TripAction.ASSIGN_EQUIPMENT,
      TripAction.ADD_LOAD,
      TripAction.START,
    ])
      expect(visible.includes(id)).toBe(planned);
    expect(visible.includes(TripAction.DISPATCH)).toBe(status === TripStatus.PLANNED);
    expect(visible.includes(TripAction.COMPLETE)).toBe(status === TripStatus.IN_PROGRESS);
    expect(visible.includes(TripAction.CANCEL)).toBe(planned || status === TripStatus.IN_PROGRESS);
  });
  it('allows deadhead trips but checks assets and loaded freight', () => {
    expect(canStartTrip(actionTrip())).toBe(true);
    expect(canStartTrip(actionTrip({ truckId: '' }))).toBe(false);
    expect(canStartTrip(actionTrip({ driverId: '' }))).toBe(false);
    expect(canStartTrip(actionTrip({ driver: undefined }))).toBe(false);
    expect(canStartTrip(actionTrip({ truck: undefined }))).toBe(false);
    expect(canStartTrip(actionTrip({ trailerId: 'trailer-1', trailer: null }))).toBe(false);
    expect(canStartTrip(actionTrip({ tripLoad_trip: undefined }))).toBe(false);
    expect(canStartTrip(actionTrip({ tripLoad_trip: [actionLink()] }))).toBe(true);
    expect(canStartTrip(actionTrip({ tripLoad_trip: [actionLink({ load: undefined })] }))).toBe(
      false,
    );
    expect(
      canStartTrip(
        actionTrip({
          tripLoad_trip: [actionLink({ load: actionLoad({ status: LoadStatus.CANCELLED }) })],
        }),
      ),
    ).toBe(false);
  });
  it('completion delivers active freight and permits completed or removed assignments', () => {
    const trip = actionTrip({
      status: TripStatus.IN_PROGRESS,
      startDate: '2026-10-01',
      startOdometer: '0',
    });
    expect(
      canCompleteTrip({
        ...trip,
        tripLoad_trip: [
          actionLink({
            status: TripLoadStatus.IN_PROGRESS,
            load: actionLoad({ status: LoadStatus.IN_TRANSIT }),
          }),
        ],
      }),
    ).toBe(true);
    expect(
      canCompleteTrip({
        ...trip,
        tripLoad_trip: [
          actionLink({
            status: TripLoadStatus.COMPLETED,
            load: actionLoad({ status: LoadStatus.DELIVERED }),
          }),
        ],
      }),
    ).toBe(true);
    expect(
      canCompleteTrip({ ...trip, tripLoad_trip: [actionLink({ status: TripLoadStatus.REMOVED })] }),
    ).toBe(true);
    expect(canCompleteTrip({ ...trip, tripLoad_trip: [actionLink()] })).toBe(false);
    expect(canCompleteTrip({ ...trip, startOdometer: null })).toBe(false);
    expect(canCompleteTrip({ ...trip, startDate: null })).toBe(false);
    expect(removableTripLoads({ ...trip, tripLoad_trip: [actionLink()] })).toEqual([]);
  });
});
