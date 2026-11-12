import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RecordAction, RecordState } from '../../domain/models/record-state';
import { AppRessource } from '../config/domain-options';
import { ActionsService } from '../services/actions.service';
import { RecordActionDialog } from './record-action-dialog';

describe('cancellation confirmation', () => {
  function setup(resource: AppRessource, record: RecordState) {
    const actions = {
      selection: signal({ resource, record, action: RecordAction.CANCEL }),
      submit: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: ActionsService, useValue: actions }],
    });
    const dialog = TestBed.runInInjectionContext(() => new RecordActionDialog());
    return { dialog, actions };
  }

  it.each([AppRessource.LOADS, AppRessource.TRIPS])(
    'cancels an unstarted %s record without a reason',
    (resource) => {
      const { dialog, actions } = setup(resource, { id: 'record-1', status: 'PLANNED' });
      expect(dialog.ready()).toBe(true);
      dialog.submit();
      expect(actions.submit).toHaveBeenCalledWith({});
    },
  );

  it('still requires execution details when cancelling a started trip', () => {
    const { dialog, actions } = setup(AppRessource.TRIPS, {
      id: 'trip-1',
      status: 'IN_PROGRESS',
      startDate: '2026-11-11T08:00:00Z',
      startOdometer: '100',
    });
    expect(dialog.ready()).toBe(false);
    dialog.submit();
    expect(actions.submit).not.toHaveBeenCalled();
    dialog.endDate.set('2026-11-11T12:00');
    dialog.endOdometer.set(150);
    expect(dialog.ready()).toBe(true);
    dialog.submit();
    expect(actions.submit).toHaveBeenCalledWith({
      endDate: new Date('2026-11-11T12:00').toISOString(),
      endOdometer: '150',
    });
  });
});
