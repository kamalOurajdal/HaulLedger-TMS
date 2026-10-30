import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { of, Subject } from 'rxjs';
import { ActionsService } from '../../../core/services/actions.service';
import { AuthStore } from '../../../core/auth/auth-store';
import { ApiClient } from '../../../data-access/http/api-client';
import { PerDiemPanel } from './per-diem-panel';
it('renders supplied driver tab rows and emits filters without issuing an independent request', async () => {
  const api = { get: vi.fn(() => of({ data: [] })) };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      providePrimeNG({ unstyled: true }),
      { provide: ApiClient, useValue: api },
      { provide: ActionsService, useValue: { saved: new Subject<void>() } },
      {
        provide: AuthStore,
        useValue: { company: signal({ id: 'company' }), user: signal({ role: 'OWNER' }) },
      },
    ],
  });
  const fixture = TestBed.createComponent(PerDiemPanel);
  fixture.componentRef.setInput('owned', true);
  fixture.componentRef.setInput('driverId', 'driver-1');
  fixture.componentRef.setInput('pageData', {
    data: [],
    meta: { page: 1, pageSize: 25, total: 0, totalPages: 0 },
    summary: {},
  });
  const query = vi.fn();
  fixture.componentInstance.loadPage.subscribe(query);
  fixture.detectChanges();
  await fixture.whenStable();
  expect(api.get).not.toHaveBeenCalled();
  fixture.componentInstance.status = 'APPROVED';
  fixture.componentInstance.load(true);
  expect(query).toHaveBeenCalledWith(
    expect.objectContaining({ driverId: 'driver-1', status: 'APPROVED', page: 1 }),
  );
});
