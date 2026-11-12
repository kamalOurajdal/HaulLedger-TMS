import { provideFormDialog } from '../../testing/form-dialog';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, Subject } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { ApiClient } from '../../data-access/http/api-client';
import { LoadsTable } from './loads-table';
const page = { data: [], meta: { page: 1, pageSize: 10, total: 0, totalPages: 0 } };
describe('Loads table subscriptions', () => {
  let get: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    get = vi.fn(() => of(page));
    TestBed.configureTestingModule({
      providers: [
        ...provideFormDialog(false),
        provideRouter([]),
        { provide: ApiClient, useValue: { get } },
        { provide: AuthStore, useValue: { company: signal({ id: 'company-1' }) } },
        { provide: ActionsService, useValue: { saved: new Subject<void>() } },
      ],
    });
    TestBed.overrideComponent(LoadsTable, { set: { template: '', imports: [] } });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });
  it('debounces search, cancels superseded requests, and retains fixed driver scope', async () => {
    const cancelled = vi.fn();
    get.mockImplementation(() => new Observable(() => cancelled));
    const fixture = TestBed.createComponent(LoadsTable);
    fixture.componentRef.setInput('fixedFilters', { driverId: 'driver-1' });
    const table = fixture.componentInstance;
    TestBed.tick();
    expect(get).toHaveBeenCalledTimes(1);
    table.search.set('Ac');
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(200);
    table.search.set('Acme');
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(349);
    TestBed.tick();
    expect(get).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    TestBed.tick();
    expect(cancelled).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenLastCalledWith(
      'loads',
      expect.objectContaining({ driverId: 'driver-1', search: 'Acme', page: 1 }),
    );
    table.pageChanges.next({ page: 2, pageSize: 25 });
    expect(get).toHaveBeenLastCalledWith(
      'loads',
      expect.objectContaining({ driverId: 'driver-1', search: 'Acme', page: 2 }),
    );
  });
});
