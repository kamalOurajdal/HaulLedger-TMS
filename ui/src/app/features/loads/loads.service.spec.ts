import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LoadsService } from './loads.service';
describe('LoadsService HTTP ownership', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }),
  );
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  it('returns cold pages and preserves all screen filters', () => {
    const service = TestBed.inject(LoadsService),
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
    http.expectNone((request) => request.url.endsWith('/workspace/loads'));
    const next = vi.fn();
    result.subscribe(next);
    const request = http.expectOne((request) => request.url.endsWith('/workspace/loads'));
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
    const service = TestBed.inject(LoadsService);
    service.stats({ search: 'Acme', page: 3, pageSize: 10 }).subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne((request) =>
      request.url.endsWith('/workspace/loads/stats'),
    );
    expect(request.request.params.keys()).toEqual(['search']);
    request.flush({ total: 42 });
  });
  it('fetches only its parent record and financials, without loading related tabs', () => {
    const next = vi.fn();
    TestBed.inject(LoadsService).get('record-1').subscribe(next);
    const request = TestBed.inject(HttpTestingController).expectOne((request) =>
      request.url.endsWith('/workspace/loads/record-1'),
    );
    request.flush({
      data: { id: 'record-1', notes: null },
      financials: { 'loads:record-1': { revenue: '1200.50' } },
    });
    expect(next).toHaveBeenCalledWith({
      id: 'record-1',
      notes: null,
      financials: { 'loads:record-1': { revenue: '1200.50' } },
    });
  });
  it('removes a load using the supplied trip id without reading a cache or refreshing lists', () => {
    const http = TestBed.inject(HttpTestingController);
    const command = TestBed.inject(LoadsService).removeLoadFromTrip('load-1', 'trip-1');
    http.expectNone(() => true);
    command.subscribe();
    const req = http.expectOne((request) => request.url.endsWith('/trips/trip-1/loads/load-1'));
    expect(req.request.method).toBe('DELETE');
    req.flush({ id: 'load-1' });
    http.expectNone(() => true);
  });
});
