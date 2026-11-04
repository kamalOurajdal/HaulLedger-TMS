import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MaintenanceService } from './maintenance.service';
describe('MaintenanceService HTTP ownership', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }),
  );
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  it('returns cold pages and preserves all screen filters', () => {
    const service = TestBed.inject(MaintenanceService),
      http = TestBed.inject(HttpTestingController);
    const query = {
      search: 'Acme',
      tab: 'Available',
      status: 'ACTIVE',
      origin: 'Dallas',
      destination: 'Austin',
      dateFrom: '2026-10-01',
      dateTo: '2026-10-26',
      page: 2,
      pageSize: 25,
    };
    const result = service.list(query);
    http.expectNone((request) => request.url.endsWith('/maintenance'));
    const next = vi.fn();
    result.subscribe(next);
    const request = http.expectOne((request) => request.url.endsWith('/maintenance'));
    for (const [key, value] of Object.entries(query))
      expect(request.request.params.get(key)).toBe(String(value));
    const page = {
      data: [{ id: 'record-1', amount: '123.450', notes: null }],
      meta: { page: 2, pageSize: 25, total: 26, totalPages: 2 },
    };
    request.flush(page);
    expect(next).toHaveBeenCalledWith(page);
  });
  it('requests stats separately, omitting only pagination', () => {
    const service = TestBed.inject(MaintenanceService);
    service.stats({ search: 'Acme', page: 3, pageSize: 10 }).subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne((request) =>
      request.url.endsWith('/maintenance/stats'),
    );
    expect(request.request.params.keys()).toEqual(['search']);
    request.flush({ total: 42 });
  });
  it('fetches only its parent record, without loading related tabs', () => {
    const next = vi.fn();
    TestBed.inject(MaintenanceService).get('record-1').subscribe(next);
    const request = TestBed.inject(HttpTestingController).expectOne((request) =>
      request.url.endsWith('/maintenance/record-1'),
    );
    request.flush({
      data: { id: 'record-1', notes: null },
    });
    expect(next).toHaveBeenCalledWith({
      id: 'record-1',
      notes: null,
    });
  });
  it('fetches the selected schedule for logging a service', () => {
    const next = vi.fn();
    TestBed.inject(MaintenanceService).getSchedule('schedule-1').subscribe(next);
    const request = TestBed.inject(HttpTestingController).expectOne((request) =>
      request.url.endsWith('/maintenance-schedules/schedule-1'),
    );
    request.flush({ data: { id: 'schedule-1', intervalMiles: 25000 } });
    expect(next).toHaveBeenCalledWith({ id: 'schedule-1', intervalMiles: 25000 });
  });
});
