import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { AppRessource } from '../../core/config/domain-options';
import { ApiClient } from '../../data-access/http/api-client';
import { LifecycleRepository } from '../../data-access/http/lifecycle.repository';
import { LifecycleAction } from '../../domain/models/lifecycle';
import { DataTable } from '../../shared/components/data-table';
import { MaintenancePage } from './maintenance';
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
    const repository = { get: vi.fn(() => of(record)), execute: vi.fn(() => of({})) };
    TestBed.configureTestingModule({
      imports: [MaintenancePage],
      providers: [
        ConfirmationService,
        MessageService,
        provideRouter([]),
        providePrimeNG({ unstyled: true }),
        {
          provide: AuthStore,
          useValue: { company: signal({ id: 'company-1' }), user: signal({ role: 'OWNER' }) },
        },
        { provide: ApiClient, useValue: { get: vi.fn(() => of({ data: [] })) } },
        { provide: LifecycleRepository, useValue: repository },
        {
          provide: MaintenanceService,
          useValue: {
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
    const items = history.menuItems(record);
    expect(items.map((item) => item.label)).toEqual([
      'View details',
      'Edit',
      'Add expense',
      'Delete',
    ]);
    expect(schedules.menuItems(schedule).map((item) => item.label)).toEqual([
      'Edit schedule',
      'Log service',
      'Delete',
    ]);
    schedules
      .menuItems(schedule)
      .find((item) => item.label === 'Log service')!
      .command?.({});
    expect(fixture.componentInstance.actionsService.values['scheduleId']).toBe(schedule.id);
    items.find((item) => item.label === 'Delete')!.command?.({});
    await fixture.whenStable();
    expect(repository.get).toHaveBeenCalledWith(AppRessource.MAINTENANCE, record.id);
    expect(repository.execute).not.toHaveBeenCalled();
    expect(history.lifecycleActions.selection()).toMatchObject({
      resource: AppRessource.MAINTENANCE,
      action: LifecycleAction.DELETE,
      record,
    });
    await history.lifecycleActions.submit({});
    expect(repository.execute).toHaveBeenCalledExactlyOnceWith(
      AppRessource.MAINTENANCE,
      record.id,
      LifecycleAction.DELETE,
      {},
    );
  });
});
