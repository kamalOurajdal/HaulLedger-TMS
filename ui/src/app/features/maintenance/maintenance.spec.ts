import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ApiClient } from '../../data-access/http/api-client';
import { DataTable } from '../../shared/components/data-table';
import { MaintenancePage } from './maintenance';
import { MaintenanceActions } from './maintenance-actions';
import { MaintenanceTable } from './maintenance-table';
import { MaintenanceService } from './maintenance.service';

describe('maintenance page actions', () => {
  it('exposes service actions and confirms deletion with every expense and provides schedule management actions', async () => {
    const record = {
      id: 'maintenance-1',
      serviceType: 'Service',
      serviceDate: '2026-11-04',
      cost: '150.00',
      expenses: [
        { id: 'expense-1', amount: '100.00' },
        { id: 'expense-2', amount: '50.00' },
      ],
      lifecycle: { delete: { allowed: true, reasons: [] } },
    };
    const schedule = {
      id: 'schedule-1',
      serviceType: 'Service',
      truckId: 'truck-1',
      status: 'ACTIVE',
    };
    const meta = { page: 1, pageSize: 10, total: 1, totalPages: 1 };
    const api = {
      get: vi.fn((_path: string) => of(record)),
      delete: vi.fn((_path: string) => of({})),
    };
    TestBed.configureTestingModule({
      imports: [MaintenancePage],
      providers: [
        ConfirmationService,
        MessageService,
        provideRouter([]),
        providePrimeNG({ unstyled: true }),
        {
          provide: AuthStore,
          useValue: {
            company: signal({ id: 'company-1' }),
            user: signal({ role: 'OWNER' }),
            hasAccess: AuthStore.prototype.hasAccess,
          },
        },
        { provide: ApiClient, useValue: api },
        {
          provide: MaintenanceService,
          useValue: {
            get: vi.fn(() => {
              api.get('maintenance/' + record.id);
              return of(record);
            }),
            delete: vi.fn((id: string) => api.delete('maintenance/' + id)),
            list: vi.fn(() => of({ data: [record], meta })),
            schedules: vi.fn(() => of({ data: [schedule], meta })),
            stats: vi.fn(() => of({ cost: 150, total: 1, due: 0 })),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(MaintenancePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const tables = fixture.debugElement
      .queryAll(By.directive(DataTable))
      .map((node) => node.componentInstance as DataTable);
    const history = tables.find((table) => table.resource() === 'maintenance')!;
    const schedules = tables.find((table) => table.resource() === 'maintenance-schedules')!;
    expect(history).toBeDefined();
    expect(schedules).toBeDefined();
    const items = history.actions();
    expect(items.map((item) => item.tooltip)).toEqual([
      'View details',
      'Edit',
      'Add expense',
      'Delete',
    ]);
    expect(schedules.actions().map((item) => item.tooltip)).toEqual([
      'Edit schedule',
      'Log service',
      'Delete',
    ]);
    schedules
      .actions()
      .find((item) => item.tooltip === 'Log service')!
      .onClick(schedule);
    expect(fixture.componentInstance.actionsService.values['scheduleId']).toBe(schedule.id);
    items.find((item) => item.tooltip === 'Delete')!.onClick(record);
    await fixture.whenStable();
    expect(api.get).toHaveBeenCalledWith('maintenance/' + record.id);
    expect(api.delete).not.toHaveBeenCalled();
    const actions = fixture.debugElement
      .query(By.directive(MaintenanceTable))
      .injector.get(MaintenanceActions);
    expect(actions.deletion()).toEqual(record);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.body.textContent).toContain('Total cost being removed:');
    expect(document.body.textContent).toContain('$150.00');
    await actions.submitDeletion();
    expect(api.delete).toHaveBeenCalledExactlyOnceWith('maintenance/' + record.id);
  });
});
