import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { InvoicesService } from './invoices.service';
describe('InvoicesService HTTP ownership', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }),
  );
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  it('returns cold pages and preserves all screen filters', () => {
    const service = TestBed.inject(InvoicesService),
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
    http.expectNone((request) => request.url.endsWith('/workspace/invoices'));
    const next = vi.fn();
    result.subscribe(next);
    const request = http.expectOne((request) => request.url.endsWith('/workspace/invoices'));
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
    const service = TestBed.inject(InvoicesService);
    service.stats({ search: 'Acme', page: 3, pageSize: 10 }).subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne((request) =>
      request.url.endsWith('/workspace/invoices/stats'),
    );
    expect(request.request.params.keys()).toEqual(['search']);
    request.flush({ total: 42 });
  });
  it('fetches only its parent record and financials, without loading related tabs', () => {
    const next = vi.fn();
    TestBed.inject(InvoicesService).get('record-1').subscribe(next);
    const request = TestBed.inject(HttpTestingController).expectOne((request) =>
      request.url.endsWith('/workspace/invoices/record-1'),
    );
    request.flush({
      data: { id: 'record-1', notes: null },
      financials: { 'invoices:record-1': { revenue: '1200.50' } },
    });
    expect(next).toHaveBeenCalledWith({
      id: 'record-1',
      notes: null,
      financials: { 'invoices:record-1': { revenue: '1200.50' } },
    });
  });
  it('requests sorted invoice payments from the backend', () => {
    TestBed.inject(InvoicesService)
      .payments('invoice-1', 2, { sortBy: 'amount', sortOrder: 'asc' })
      .subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne((request) =>
      request.url.endsWith('/workspace/payments'),
    );
    expect(request.request.params.get('invoiceId')).toBe('invoice-1');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('sortBy')).toBe('amount');
    expect(request.request.params.get('sortOrder')).toBe('asc');
    request.flush({ data: [], meta: { page: 2, pageSize: 10, total: 0, totalPages: 0 } });
  });
  it('pages documents for the selected invoice load', () => {
    TestBed.inject(InvoicesService).documents('load-1', 2).subscribe();
    const request = TestBed.inject(HttpTestingController).expectOne((request) =>
      request.url.endsWith('/workspace/documents'),
    );
    expect(request.request.params.get('loadId')).toBe('load-1');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.has('invoiceId')).toBe(false);
    request.flush({ data: [], meta: { page: 2, pageSize: 10, total: 0, totalPages: 0 } });
  });
});
