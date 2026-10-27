import { signal, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { Observable } from 'rxjs';
import { ApiClient } from '../../data-access/http/api-client';
import { DriverForm } from '../../features/drivers/driver-form/driver-form';
import { ExpenseForm } from '../../features/expenses/expense-form/expense-form';
import { FuelForm } from '../../features/fuel/fuel-form/fuel-form';
import { InvoiceEditor } from '../../features/invoices/invoice-editor/invoice-editor';
import { DispatchLoad } from '../../features/loads/dispatch-load/dispatch-load';
import { LoadForm } from '../../features/loads/load-form/load-form';
import { MaintenanceForm } from '../../features/maintenance/maintenance-form/maintenance-form';
import { PaymentForm } from '../../features/payments/payment-form/payment-form';
import { SettlementForm } from '../../features/settlements/settlement-form/settlement-form';
import { TripForm } from '../../features/trips/trip-form/trip-form';
import { apiFixture } from '../../testing/api-fixture';
import { AuthStore } from '../auth/auth-store';
import { ActionsService } from '../services/actions.service';

describe('Feature-owned form requests', () => {
  beforeEach(() => {
    window.matchMedia ??= () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent() {
        return true;
      },
      media: '',
      onchange: null,
    });
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        providePrimeNG({ unstyled: true }),
        MessageService,
        ConfirmationService,
        { provide: ApiClient, useFactory: apiFixture },
        {
          provide: AuthStore,
          useValue: { company: signal({ id: 'company-1' }), user: signal({ role: 'OWNER' }) },
        },
      ],
    });
  });
  const cases: [string, Type<unknown>][] = [
    ['New Load', LoadForm],
    ['Add Driver', DriverForm],
    ['New Trip', TripForm],
    ['Create Invoice', InvoiceEditor],
    ['Add Expense', ExpenseForm],
    ['Add Fuel', FuelForm],
    ['Add Maintenance', MaintenanceForm],
    ['Create Settlement', SettlementForm],
    ['Record Payment', PaymentForm],
  ];
  for (const [title, component] of cases) {
    it(`${title} renders without preloading other feature collections`, async () => {
      await TestBed.inject(ActionsService).open(title);
      const fixture = TestBed.createComponent(component);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('form, app-form-shell')).not.toBeNull();
      expect(TestBed.inject(ApiClient).get).not.toHaveBeenCalled();
      fixture.destroy();
    });
  }
  it('loads an edited load through LoadsService only', async () => {
    await TestBed.inject(ActionsService).open('Edit Load', 'HL-1058');
    const fixture = TestBed.createComponent(LoadForm);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(TestBed.inject(ApiClient).get).toHaveBeenCalledExactlyOnceWith(
      'workspace/loads/HL-1058',
    );
    expect(fixture.componentInstance.existing?.loadNumber).toBe('HL-1058');
  });
  it('loads a dispatch parent without prefetching asset or trip options', async () => {
    await TestBed.inject(ActionsService).open('Dispatch Load', 'HL-1058');
    const fixture = TestBed.createComponent(DispatchLoad);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(TestBed.inject(ApiClient).get).toHaveBeenCalledExactlyOnceWith(
      'workspace/loads/HL-1058',
    );
  });
  it('retains explicit expense associations without looking up a record graph', async () => {
    await TestBed.inject(ActionsService).open('Add Expense', 'load-1', {
      loadId: 'load-1',
      truckId: 'truck-1',
    });
    const fixture = TestBed.createComponent(ExpenseForm);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.getRawValue()).toMatchObject({
      loadId: 'load-1',
      truckId: 'truck-1',
    });
    expect(TestBed.inject(ApiClient).get).not.toHaveBeenCalled();
  });
  it('cancels obsolete settlement previews and unsubscribes on destroy', async () => {
    vi.useFakeTimers();
    try {
      await TestBed.inject(ActionsService).open('Create Settlement', 'driver-1');
      const cancelled = vi.fn();
      vi.mocked(TestBed.inject(ApiClient).get).mockReturnValue(new Observable(() => cancelled));
      const fixture = TestBed.createComponent(SettlementForm);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(350);
      fixture.componentInstance.form.controls.bonus.setValue(25);
      await vi.advanceTimersByTimeAsync(350);
      expect(cancelled).toHaveBeenCalledTimes(1);
      fixture.destroy();
      expect(cancelled).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
