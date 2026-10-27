import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TrucksService } from './trucks.service';
describe('TrucksService HTTP ownership', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }),
  );
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  it('returns cold pages and preserves all screen filters', () => {
    const service = TestBed.inject(TrucksService),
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
    http.expectNone((request) => request.url.endsWith('/workspace/trucks'));
    const next = vi.fn();
    result.subscribe(next);
    const request = http.expectOne((request) => request.url.endsWith('/workspace/trucks'));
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
    const service = TestBed.inject(TrucksService);
    service.stats({ search: 'Acme', page: 3, pageSize: 10 }).subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne((request) =>
      request.url.endsWith('/workspace/trucks/stats'),
    );
    expect(request.request.params.keys()).toEqual(['search']);
    request.flush({ total: 42 });
  });
  it('fetches only its parent record and financials, without loading related tabs', () => {
    const next = vi.fn();
    TestBed.inject(TrucksService).get('record-1').subscribe(next);
    const request = TestBed.inject(HttpTestingController).expectOne((request) =>
      request.url.endsWith('/workspace/trucks/record-1'),
    );
    request.flush({
      data: { id: 'record-1', notes: null },
      financials: { 'trucks:record-1': { revenue: '1200.50' } },
    });
    expect(next).toHaveBeenCalledWith({
      id: 'record-1',
      notes: null,
      financials: { 'trucks:record-1': { revenue: '1200.50' } },
    });
  });
  it('passes explicit clears and decimal strings unchanged, without any refresh side effects', () => {
    const http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(TrucksService);
    const input = { odometer: '123456.789', registrationExpiration: null };
    const command = service.update('truck-1', input);
    http.expectNone(() => true);
    const next = vi.fn();
    command.subscribe(next);
    const req = http.expectOne((request) => request.url.endsWith('/trucks/truck-1'));
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toBe(input);
    req.flush({ id: 'truck-1', ...input });
    expect(next).toHaveBeenCalledWith({ id: 'truck-1', ...input });
    http.expectNone(() => true);
  });
});
