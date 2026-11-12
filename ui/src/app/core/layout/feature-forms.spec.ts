import { provideFormDialog } from '../../testing/form-dialog';
import { configureFormDialog } from '../../testing/form-dialog';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { signal, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { Observable, of, Subject } from 'rxjs';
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
        ...provideFormDialog(true),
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
      await configureFormDialog({ mode: FormMode.Create });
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
    await configureFormDialog({ mode: FormMode.Edit, recordId: 'HL-1058' });
    const fixture = TestBed.createComponent(LoadForm);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(TestBed.inject(ApiClient).get).toHaveBeenCalledExactlyOnceWith('loads/HL-1058');
    expect(fixture.componentInstance.isEditMode).toBe(true);
    expect(fixture.componentInstance.initializing()).toBe(false);
    expect(fixture.componentInstance.form.controls.customerId.value).toBeTruthy();
    await fixture.componentInstance.save();
    expect(TestBed.inject(ApiClient).patch).toHaveBeenCalledWith(
      'loads/HL-1058',
      expect.objectContaining({ customerId: expect.any(String) }),
    );
    expect(TestBed.inject(ApiClient).post).not.toHaveBeenCalled();
  });
  it('duplicates any load as a new draft without copying its identity or assignment', async () => {
    const api = TestBed.inject(ApiClient);
    vi.mocked(api.get).mockReturnValue(
      of({
        data: {
          id: 'load-paid',
          loadNumber: 'L-PAID',
          customerId: 'customer-1',
          status: 'PAID',
          rate: '900',
          assignment: { tripId: 'trip-1' },
          loadStop_load: [
            { id: 'stop-1', type: 'PICKUP', city: 'Dallas', state: 'TX' },
            { id: 'stop-2', type: 'DELIVERY', city: 'Austin', state: 'TX' },
          ],
        },
      }),
    );
    await configureFormDialog({ mode: FormMode.Duplicate, recordId: 'load-paid' });
    const fixture = TestBed.createComponent(LoadForm);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.isEditMode).toBe(false);
    expect(fixture.componentInstance.isDuplicateMode).toBe(true);
    expect(fixture.componentInstance.stops.length).toBe(2);
    await fixture.componentInstance.save();
    expect(api.patch).not.toHaveBeenCalled();
    expect(api.post).toHaveBeenCalledWith(
      'loads',
      expect.objectContaining({ customerId: 'customer-1', rate: '900.00' }),
    );
    const payload = vi.mocked(api.post).mock.calls[0][1] as Record<string, unknown>;
    for (const key of ['id', 'loadNumber', 'status', 'assignment', 'invoiceLineItem_load'])
      expect(payload).not.toHaveProperty(key);
    expect(payload['stops']).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ city: 'Dallas' }),
        expect.objectContaining({ city: 'Austin' }),
      ]),
    );
    for (const stop of payload['stops'] as Record<string, unknown>[])
      expect(stop).not.toHaveProperty('id');
  });

  it('does not create a duplicate before the source load has populated the form', async () => {
    const api = TestBed.inject(ApiClient);
    vi.mocked(api.get).mockReturnValue(new Subject());
    await configureFormDialog({ mode: FormMode.Duplicate, recordId: 'load-pending' });
    const fixture = TestBed.createComponent(LoadForm);
    fixture.detectChanges();
    const form = fixture.componentInstance;
    form.form.patchValue({ customerId: 'customer-1', rate: 900 });
    form.stops.at(0).patchValue({ city: 'Dallas', state: 'TX' });
    form.stops.at(1).patchValue({ city: 'Austin', state: 'TX' });
    expect(form.form.valid).toBe(true);

    await form.save();

    expect(api.post).not.toHaveBeenCalled();
    expect(api.patch).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('starts an invoice with the selected load and customer', async () => {
    const api = TestBed.inject(ApiClient);
    vi.mocked(api.get).mockReturnValue(
      of({
        data: {
          id: 'load-1',
          loadNumber: 'L-1',
          customerId: 'customer-1',
          rate: '1250',
          loadStop_load: [],
        },
      }),
    );
    await configureFormDialog({
      mode: FormMode.Create,
      values: {
        customerId: 'customer-1',
        loadId: 'load-1',
      },
    });
    const fixture = TestBed.createComponent(InvoiceEditor);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.customerId.value).toBe('customer-1');
    expect(fixture.componentInstance.lines.getRawValue()).toEqual([
      expect.objectContaining({ loadId: 'load-1', rate: 1250 }),
    ]);
    fixture.destroy();
  });

  it('loads a dispatch parent without prefetching asset or trip options', async () => {
    await configureFormDialog({ loadId: 'HL-1058' });
    const fixture = TestBed.createComponent(DispatchLoad);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(TestBed.inject(ApiClient).get).toHaveBeenCalledExactlyOnceWith('loads/HL-1058');
  });
  it('retains explicit expense associations without looking up a record graph', async () => {
    await configureFormDialog({
      mode: FormMode.Create,
      values: {
        tripId: 'trip-1',
        truckId: 'truck-1',
      },
    });
    const fixture = TestBed.createComponent(ExpenseForm);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.getRawValue()).toMatchObject({
      tripId: 'trip-1',
      truckId: 'truck-1',
    });
    expect(TestBed.inject(ApiClient).get).not.toHaveBeenCalled();
  });
  it('cancels obsolete settlement previews and unsubscribes on destroy', async () => {
    vi.useFakeTimers();
    try {
      await configureFormDialog({ mode: FormMode.Create, values: { driverId: 'driver-1', ...{} } });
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
