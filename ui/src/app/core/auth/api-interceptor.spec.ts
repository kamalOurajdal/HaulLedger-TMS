import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiClient } from '../../data-access/http/api-client';
import { apiInterceptor } from './api-interceptor';

describe('ApiClient authenticated requests', () => {
  it('keeps credentials and retries through the same wrapper after session refresh', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const received = vi.fn();
    TestBed.inject(ApiClient).get('workspace/loads', { page: 2 }).subscribe(received);
    const initial = http.expectOne((req) => req.url.endsWith('/workspace/loads'));
    expect(initial.request.withCredentials).toBe(true);
    expect(initial.request.headers.get('X-HaulLedger-Request')).toBe('web');
    initial.flush({}, { status: 401, statusText: 'Unauthorized' });
    const refresh = http.expectOne((req) => req.url.endsWith('/auth/refresh'));
    expect(refresh.request.method).toBe('POST');
    expect(refresh.request.withCredentials).toBe(true);
    refresh.flush({});
    const retry = http.expectOne((req) => req.url.endsWith('/workspace/loads'));
    expect(retry.request.params.get('page')).toBe('2');
    retry.flush({ data: [], meta: { page: 2, pageSize: 10, total: 0, totalPages: 0 } });
    expect(received).toHaveBeenCalledOnce();
    http.verify();
  });
});
