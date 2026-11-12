import { DynamicDialogRef } from 'primeng/dynamicdialog';
import { provideFormDialog } from '../../testing/form-dialog';
import { configureFormDialog } from '../../testing/form-dialog';
import { FormMode } from './form-dialog-data';
import { signal, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { ApiClient } from '../../data-access/http/api-client';
import { CustomerForm } from '../../features/customers/customer-form/customer-form';
import { DocumentForm } from '../../features/documents/document-form/document-form';
import { DriverForm } from '../../features/drivers/driver-form/driver-form';
import { ExpenseForm } from '../../features/expenses/expense-form/expense-form';
import { InvoiceEditor } from '../../features/invoices/invoice-editor/invoice-editor';
import { AssignLoadForm } from '../../features/loads/assign-load/assign-load';
import { DispatchLoad } from '../../features/loads/dispatch-load/dispatch-load';
import { LoadForm } from '../../features/loads/load-form/load-form';
import { MaintenanceForm } from '../../features/maintenance/maintenance-form/maintenance-form';
import { MaintenanceScheduleForm } from '../../features/maintenance/maintenance-schedule-form/maintenance-schedule-form';
import { PaymentForm } from '../../features/payments/payment-form/payment-form';
import { PerDiemForm } from '../../features/per-diems/per-diem-form/per-diem-form';
import { SettlementForm } from '../../features/settlements/settlement-form/settlement-form';
import { TrailerForm } from '../../features/trailers/trailer-form/trailer-form';
import { TripForm } from '../../features/trips/trip-form/trip-form';
import { TruckForm } from '../../features/trucks/truck-form/truck-form';
import { VendorForm } from '../../features/vendors/vendor-form/vendor-form';
import { FormWorkflow } from './form-workflow';

interface Editor {
  form: FormGroup;
  wizard: FormWorkflow;
  initializing: () => boolean;
  initializationError: () => string;
  load(): void;
  save(): Promise<unknown> | undefined;
}

const cases: {
  name: string;
  component: Type<Editor>;
  path: string;
  record: object;
  values: object;
  payload: object;
}[] = [
  {
    name: 'Truck',
    component: TruckForm,
    path: 'trucks',
    record: {
      unitNumber: 'T01',
      status: 'AVAILABLE',
      year: 2024,
      currentOdometer: '123456.75',
      registrationExpiration: '2027-06-15T00:00:00.000Z',
    },
    values: {
      unitNumber: 'T01',
      status: 'AVAILABLE',
      year: 2024,
      currentOdometer: 123456.75,
      registrationExpiration: new Date(2027, 5, 15),
    },
    payload: {
      unitNumber: 'T01',
      year: 2024,
      currentOdometer: '123456.75',
      registrationExpiration: '2027-06-15T00:00:00.000Z',
      insuranceExpiration: null,
    },
  },
  {
    name: 'Trailer',
    component: TrailerForm,
    path: 'trailers',
    record: {
      unitNumber: 'TR01',
      type: 'DRY_VAN',
      year: 2022,
      status: 'AVAILABLE',
      inspectionExpiration: '2027-04-16T00:00:00.000Z',
    },
    values: {
      unitNumber: 'TR01',
      type: 'DRY_VAN',
      year: 2022,
      status: 'AVAILABLE',
      inspectionExpiration: new Date(2027, 3, 16),
    },
    payload: {
      unitNumber: 'TR01',
      year: 2022,
      inspectionExpiration: '2027-04-16T00:00:00.000Z',
      registrationExpiration: null,
    },
  },
  {
    name: 'Customer',
    component: CustomerForm,
    path: 'customers',
    record: {
      name: 'Acme',
      type: 'BROKER',
      paymentTermsDays: 30,
      creditLimit: '1250.50',
      status: 'ACTIVE',
    },
    values: {
      name: 'Acme',
      type: 'BROKER',
      paymentTermsDays: 30,
      creditLimit: 1250.5,
      status: 'ACTIVE',
    },
    payload: { name: 'Acme', type: 'BROKER', paymentTermsDays: 30, creditLimit: '1250.50' },
  },
  {
    name: 'Vendor',
    component: VendorForm,
    path: 'vendors',
    record: { name: 'Shop', type: 'MAINTENANCE_REPAIR', phone: null, email: 'shop@example.com' },
    values: { name: 'Shop', type: 'MAINTENANCE_REPAIR', phone: '', email: 'shop@example.com' },
    payload: { name: 'Shop', type: 'MAINTENANCE_REPAIR', email: 'shop@example.com' },
  },
  {
    name: 'Trip',
    component: TripForm,
    path: 'trips',
    record: {
      truckId: 'truck-1',
      driverId: 'driver-1',
      trailerId: null,
      status: 'IN_PROGRESS',
      startDate: '2026-10-12T14:30:00.000Z',
    },
    values: {
      truckId: 'truck-1',
      driverId: 'driver-1',
      trailerId: '',
      startDate: new Date('2026-10-12T14:30:00.000Z'),
    },
    payload: { truckId: 'truck-1', driverId: 'driver-1', startDate: '2026-10-12T14:30:00.000Z' },
  },
  {
    name: 'Per Diem',
    component: PerDiemForm,
    path: 'per-diems',
    record: {
      driverId: 'driver-1',
      tripId: null,
      date: '2026-10-20',
      baseRate: '80.25',
      percentage: '75',
    },
    values: {
      driverId: 'driver-1',
      tripId: '',
      date: new Date(2026, 9, 20),
      baseRate: 80.25,
      percentage: 75,
    },
    payload: { driverId: 'driver-1', date: '2026-10-20', baseRate: '80.25', percentage: '75' },
  },
  {
    name: 'Driver',
    component: DriverForm,
    path: 'drivers',
    record: {
      firstName: 'Jane',
      lastName: 'Doe',
      hireDate: '2026-10-20',
      defaultPayRate: '0.75',
      defaultReimbursementPercent: '80',
      perDiemConfig: {
        enabled: true,
        policyMode: 'CUSTOM',
        customDailyRate: '90',
        customFullDayPercent: '100',
      },
    },
    values: {
      firstName: 'Jane',
      lastName: 'Doe',
      hireDate: new Date(2026, 9, 20),
      defaultPayRate: 0.75,
      defaultReimbursementPercent: 80,
      perDiemConfig: {
        enabled: true,
        policyMode: 'CUSTOM',
        customDailyRate: 90,
        customFullDayPercent: 100,
      },
    },
    payload: {
      firstName: 'Jane',
      lastName: 'Doe',
      hireDate: '2026-10-20T00:00:00.000Z',
      defaultPayRate: '0.7500',
      perDiemConfig: expect.objectContaining({ enabled: true, customDailyRate: '90.00' }),
    },
  },
  {
    name: 'Load',
    component: LoadForm,
    path: 'loads',
    record: {
      customerId: 'customer-1',
      rate: '1200.50',
      weightLb: '800.25',
      loadStop_load: [
        { sequence: 2, type: 'DELIVERY', city: 'Austin', state: 'TX' },
        {
          sequence: 1,
          type: 'PICKUP',
          city: 'Dallas',
          state: 'TX',
          appointmentStart: '2026-11-11T09:30:00Z',
        },
      ],
    },
    values: {
      customerId: 'customer-1',
      rate: 1200.5,
      weightLb: 800.25,
      stops: [
        expect.objectContaining({
          type: 'PICKUP',
          city: 'Dallas',
          appointmentStart: new Date('2026-11-11T09:30:00Z'),
        }),
        expect.objectContaining({ type: 'DELIVERY', city: 'Austin' }),
      ],
    },
    payload: {
      customerId: 'customer-1',
      rate: '1200.50',
      weightLb: '800.25',
      stops: [
        expect.objectContaining({
          type: 'PICKUP',
          city: 'Dallas',
          appointmentStart: new Date('2026-11-11T09:30:00Z'),
        }),
        expect.objectContaining({ type: 'DELIVERY', city: 'Austin' }),
      ],
    },
  },
  {
    name: 'Invoice',
    component: InvoiceEditor,
    path: 'invoices',
    record: {
      customerId: 'customer-1',
      invoiceDate: '2026-10-20',
      dueDate: '2026-11-20',
      adjustments: '25.50',
      invoiceLineItem_invoice: [{ description: 'Freight', quantity: '2', rate: '500.25' }],
    },
    values: {
      customerId: 'customer-1',
      invoiceDate: new Date(2026, 9, 20),
      dueDate: new Date(2026, 10, 20),
      adjustments: 25.5,
      lines: [expect.objectContaining({ description: 'Freight', quantity: 2, rate: 500.25 })],
    },
    payload: {
      customerId: 'customer-1',
      invoiceDate: '2026-10-20T00:00:00.000Z',
      adjustments: '25.50',
      lines: [expect.objectContaining({ quantity: '2.000', rate: '500.25' })],
    },
  },
];

describe('Standalone form lifecycle and requests', () => {
  const api = {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  };
  const user = signal({ role: 'OWNER' });
  const company = signal({
    id: 'company-1',
    defaultReimbursementPercent: '100',
    defaultDeductionPercent: '100',
  });

  beforeEach(() => {
    api.get.mockReset().mockReturnValue(of({ data: [] }));
    api.post.mockReset().mockReturnValue(of({}));
    api.patch.mockReset().mockReturnValue(of({}));
    user.set({ role: 'OWNER' });
    company.set({
      id: 'company-1',
      defaultReimbursementPercent: '100',
      defaultDeductionPercent: '100',
    });
    TestBed.configureTestingModule({
      providers: [
        ...provideFormDialog(true),
        { provide: ApiClient, useValue: api },
        { provide: AuthStore, useValue: { company, user } },
        ConfirmationService,
        MessageService,
      ],
    });
    for (const component of [
      ...cases.map((c) => c.component),
      MaintenanceScheduleForm,
      MaintenanceForm,
      PaymentForm,
      AssignLoadForm,
      DocumentForm,
      ExpenseForm,
      SettlementForm,
      DispatchLoad,
    ])
      TestBed.overrideComponent(component, { set: { template: '', imports: [] } });
  });

  for (const test of cases) {
    it(`${test.name} hydrates typed controls and updates the selected record`, async () => {
      await configureFormDialog({ mode: FormMode.Edit, recordId: 'record-1' });
      api.get.mockReturnValue(
        of(
          test.name === 'Per Diem'
            ? { id: 'record-1', ...test.record }
            : { data: { id: 'record-1', ...test.record } },
        ),
      );
      const fixture = TestBed.createComponent(test.component);
      const editor = fixture.componentInstance;
      expect(editor.initializing()).toBe(false);
      expect(editor.initializationError()).toBe('');
      expect(editor.form.getRawValue()).toMatchObject(test.values);
      expect(editor.form.pristine).toBe(true);
      await editor.save();
      expect(api.patch).toHaveBeenCalledWith(
        `${test.path}/record-1`,
        expect.objectContaining(test.payload),
      );
      expect(api.post).not.toHaveBeenCalled();
    });

    it(`${test.name} blocks pending/failed loads, cancels stale requests, and retries`, async () => {
      await configureFormDialog({ mode: FormMode.Edit, recordId: 'record-1' });
      const old = new Subject<{ data: object }>();
      api.get.mockReturnValue(old);
      const fixture = TestBed.createComponent(test.component);
      const editor = fixture.componentInstance;
      await editor.save();
      expect(api.patch).not.toHaveBeenCalled();
      const current = new Subject<{ data: object }>();
      api.get.mockReturnValue(current);
      editor.load();
      expect(old.observed).toBe(false);
      current.error(new Error('Unavailable'));
      expect(editor.initializationError()).toBe('Unavailable');
      await editor.save();
      expect(api.patch).not.toHaveBeenCalled();
      api.get.mockReturnValue(
        of(
          test.name === 'Per Diem'
            ? { id: 'record-1', ...test.record }
            : { data: { id: 'record-1', ...test.record } },
        ),
      );
      editor.load();
      expect(editor.form.getRawValue()).toMatchObject(test.values);
      expect(editor.initializationError()).toBe('');
      await editor.save();
      expect(api.patch).toHaveBeenCalledOnce();
    });

    it(`${test.name} handles missing records and protects edits made during loading`, async () => {
      await configureFormDialog({ mode: FormMode.Edit, recordId: 'record-1' });
      api.get.mockReturnValue(of(test.name === 'Per Diem' ? null : { data: null }));
      const fixture = TestBed.createComponent(test.component);
      const editor = fixture.componentInstance;
      expect(editor.initializationError()).toContain('not found');
      api.get.mockReturnValue(EMPTY);
      editor.load();
      expect(editor.initializationError()).toContain('not found');
      const request = new Subject<{ data: object }>();
      api.get.mockReturnValue(request);
      editor.load();
      editor.form.markAsDirty();
      const before = editor.form.getRawValue();
      request.next({ data: test.record });
      expect(editor.form.getRawValue()).toEqual(before);
      expect(editor.form.dirty).toBe(true);
      expect(editor.initializationError()).toContain('unsaved changes');
      await editor.save();
      expect(api.patch).not.toHaveBeenCalled();
      fixture.destroy();
      expect(request.observed).toBe(false);
    });
  }

  it('creates all simple records from their typed controls', async () => {
    for (const test of cases.slice(0, 7)) {
      await configureFormDialog({ mode: FormMode.Create });
      const fixture = TestBed.createComponent(test.component);
      fixture.componentInstance.form.patchValue(test.values);
      await fixture.componentInstance.save();
      expect(api.post).toHaveBeenLastCalledWith(test.path, expect.objectContaining(test.payload));
      fixture.destroy();
    }
    expect(api.patch).not.toHaveBeenCalled();
  });

  it('duplicates sorted stops into a new load and preserves stop operations', async () => {
    const test = cases.find((c) => c.name === 'Load')!;
    await configureFormDialog({ mode: FormMode.Duplicate, recordId: 'record-1' });
    api.get.mockReturnValue(
      of({
        data: {
          id: 'record-1',
          loadNumber: 'OLD',
          status: 'PAID',
          assignment: { tripId: 'trip-1' },
          ...test.record,
        },
      }),
    );
    const form = TestBed.createComponent(LoadForm).componentInstance;
    expect(form.isDuplicateMode).toBe(true);
    expect(form.isEditMode).toBe(false);
    expect(form.stops.length).toBe(2);
    form.addStop();
    form.stops.at(1).patchValue({ city: 'Waco', state: 'TX' });
    form.move(1, 2);
    form.move(1, 1);
    expect(form.stops.at(2).controls.city.value).toBe('Waco');
    form.remove(2);
    await form.save();
    expect(api.post).toHaveBeenCalledWith('loads', expect.objectContaining(test.payload));
    const payload = api.post.mock.calls[0][1];
    for (const key of ['id', 'loadNumber', 'status', 'assignment'])
      expect(payload).not.toHaveProperty(key);
    expect(api.patch).not.toHaveBeenCalled();
  });

  it('prefills a new load from inbox values and validates its default stops', async () => {
    await configureFormDialog({
      mode: FormMode.Create,
      values: {
        sourceInboxId: 'inbox-1',
        customerId: 'customer-1',
        rate: '750.50',
        poNumber: 'PO1',
      },
    });
    const form = TestBed.createComponent(LoadForm).componentInstance;
    expect(form.stops.getRawValue().map((s) => s.type)).toEqual(['PICKUP', 'DELIVERY']);
    await form.save();
    expect(api.post).not.toHaveBeenCalled();
    form.stops.at(0).patchValue({ city: 'Dallas', state: 'TX' });
    form.stops.at(1).patchValue({ city: 'Austin', state: 'TX' });
    await form.save();
    expect(api.post).toHaveBeenCalledWith(
      'loads',
      expect.objectContaining({ sourceInboxId: 'inbox-1', rate: '750.50', poNumber: 'PO1' }),
    );
  });

  it('keeps company defaults reactive without overwriting user changes or exposing restricted driver policy writes', async () => {
    await configureFormDialog({ mode: FormMode.Create });
    user.set({ role: 'DISPATCHER' });
    const fixture = TestBed.createComponent(DriverForm);
    const form = fixture.componentInstance;
    fixture.detectChanges();
    form.form.controls.defaultDeductionPercent.setValue(70);
    form.form.controls.defaultDeductionPercent.markAsDirty();
    company.set({
      id: 'company-1',
      defaultReimbursementPercent: '85',
      defaultDeductionPercent: '90',
    });
    fixture.detectChanges();
    expect(form.form.controls.defaultReimbursementPercent.value).toBe(85);
    expect(form.form.controls.defaultDeductionPercent.value).toBe(70);
    form.form.patchValue({ firstName: 'Jane', lastName: 'Doe' });
    await form.save();
    expect(api.post.mock.calls[0][1]).not.toHaveProperty('perDiemConfig');
  });

  it('retains dirty changes after save failure and blocks double saves', async () => {
    const actions = TestBed.inject(ActionsService);
    await configureFormDialog({ mode: FormMode.Create });
    const form = TestBed.createComponent(TruckForm).componentInstance;
    form.form.patchValue({ unitNumber: 'T01', status: 'AVAILABLE' });
    form.form.markAsDirty();
    const request = new Subject<object>();
    api.post.mockReturnValue(request);
    const pending = form.save();
    await form.save();
    expect(api.post).toHaveBeenCalledOnce();
    expect(form.form.dirty).toBe(true);
    request.error(new Error('Save failed'));
    await pending;
    expect(form.wizard.error).toBe('Save failed');
    expect(actions.dialogOpen()).toBe(true);
    expect(form.form.dirty).toBe(true);
    api.post.mockReturnValue(of({}));
    await form.save();
    expect(form.form.pristine).toBe(true);
    expect(actions.dialogOpen()).toBe(false);
  });

  it('confirms cancellation and cleans dirty checks without clearing a newer form callback', async () => {
    const actions = TestBed.inject(ActionsService);
    await configureFormDialog({ mode: FormMode.Create });
    const fixture = TestBed.createComponent(TruckForm);
    fixture.componentInstance.form.markAsDirty();
    const confirm = vi.spyOn(TestBed.inject(ConfirmationService), 'confirm');
    TestBed.inject(DynamicDialogRef).close();
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Discard unsaved changes?' }),
    );
    expect(actions.dialogOpen()).toBe(true);
    fixture.destroy();
    expect(actions.hasUnsavedChanges()).toBe(false);
    const first = TestBed.createComponent(TruckForm);
    const second = TestBed.createComponent(TruckForm);
    second.componentInstance.form.markAsDirty();
    first.destroy();
    expect(actions.hasUnsavedChanges()).toBe(true);
    second.destroy();
    expect(actions.hasUnsavedChanges()).toBe(false);
  });

  it('cancels pending record and save requests when destroyed', async () => {
    const actions = TestBed.inject(ActionsService);
    await configureFormDialog({ mode: FormMode.Edit, recordId: 'truck-1' });
    const request = new Subject<object>();
    api.get.mockReturnValue(request);
    const fixture = TestBed.createComponent(TruckForm);
    fixture.destroy();
    expect(request.observed).toBe(false);
    await configureFormDialog({ mode: FormMode.Create });
    const second = TestBed.createComponent(TruckForm);
    second.componentInstance.form.patchValue({ unitNumber: 'T01', status: 'AVAILABLE' });
    api.post.mockReturnValue(request);
    const pending = second.componentInstance.save();
    second.destroy();
    await pending;
    expect(request.observed).toBe(false);
    expect(actions.dialogOpen()).toBe(true);
  });

  it('loads nested planning, retries failures, validates equipment, and saves a flat schedule payload', async () => {
    await configureFormDialog({ mode: FormMode.Edit, recordId: 'schedule-1' });
    api.get.mockReturnValue(throwError(() => new Error('Offline')));
    const form = TestBed.createComponent(MaintenanceScheduleForm).componentInstance;
    await form.save();
    expect(api.patch).not.toHaveBeenCalled();
    expect(form.error()).toBe('Offline');
    api.get.mockReturnValue(
      of({
        data: {
          serviceType: 'Oil',
          truckId: 'truck-1',
          nextDueMileage: '125000.5',
          nextDueDate: '2027-05-01',
          intervalMiles: '25000',
          intervalValue: '6',
          intervalUnit: 'MONTHS',
        },
      }),
    );
    form.load();
    expect(form.planning.getRawValue()).toEqual({
      nextDueMiles: 125000.5,
      nextDueDate: new Date(2027, 4, 1),
      intervalMiles: 25000,
      intervalValue: 6,
      intervalUnit: 'MONTHS',
    });
    form.form.controls.trailerId.setValue('trailer-1');
    await form.save();
    expect(api.patch).not.toHaveBeenCalled();
    form.form.controls.trailerId.setValue('');
    await form.save();
    expect(api.patch).toHaveBeenCalledWith(
      'maintenance-schedules/schedule-1',
      expect.objectContaining({
        nextDueMileage: '125000.50',
        intervalMiles: 25000,
        intervalValue: 6,
        nextDueDate: '2027-05-01T00:00:00.000Z',
      }),
    );
    expect(api.patch.mock.calls[0][1]).not.toHaveProperty('planning');
  });

  it('creates schedules and blocks saving without a due threshold', async () => {
    await configureFormDialog({ mode: FormMode.Create });
    const form = TestBed.createComponent(MaintenanceScheduleForm).componentInstance;
    form.form.patchValue({ serviceType: 'Inspection', trailerId: 'trailer-1' });
    await form.save();
    expect(api.post).not.toHaveBeenCalled();
    form.planning.controls.nextDueDate.setValue(new Date(2027, 0, 1));
    await form.save();
    expect(api.post).toHaveBeenCalledWith(
      'maintenance-schedules',
      expect.objectContaining({ trailerId: 'trailer-1', nextDueDate: '2027-01-01T00:00:00.000Z' }),
    );
  });

  it('blocks dispatch while its parent load is unavailable and retries', async () => {
    await configureFormDialog({ loadId: 'load-1' });
    api.get.mockReturnValue(throwError(() => new Error('Offline')));
    const form = TestBed.createComponent(DispatchLoad).componentInstance;
    form.form.patchValue({ truckId: 'truck-1', driverId: 'driver-1' });
    await form.save();
    await form.dispatch();
    expect(api.post).not.toHaveBeenCalled();
    api.get.mockReturnValue(of({ data: { id: 'load-1', loadNumber: 'L01', loadStop_load: [] } }));
    form.loadRecord();
    form.selectedTripId = 'trip-1';
    await form.dispatch();
    expect(api.post).toHaveBeenCalledWith('loads/load-1/dispatch', { tripId: 'trip-1' });
  });

  it('submits an expense using its associations and decimal payload', async () => {
    await configureFormDialog({
      mode: FormMode.Create,
      values: {
        tripId: 'trip-1',
        truckId: 'truck-1',
      },
    });
    const form = TestBed.createComponent(ExpenseForm).componentInstance;
    form.form.patchValue({ categoryId: 'category-1', amount: 125.75, description: 'Parking' });
    await form.save();
    expect(api.post).toHaveBeenCalledWith(
      'expenses',
      expect.objectContaining({
        categoryId: 'category-1',
        amount: '125.75',
        tripId: 'trip-1',
        truckId: 'truck-1',
      }),
    );
  });

  it('waits for settlement previews and keeps confirmed pay in the request', async () => {
    vi.useFakeTimers();
    try {
      await configureFormDialog({ mode: FormMode.Create, values: { driverId: 'driver-1', ...{} } });
      api.get.mockReturnValue(
        of({
          lines: [
            {
              type: 'LOAD_PAY',
              loadId: 'load-1',
              description: 'Freight',
              amount: '0',
              requiresAmountConfirmation: true,
            },
          ],
          totals: {},
          needsConfirmedPay: true,
        }),
      );
      const fixture = TestBed.createComponent(SettlementForm);
      const form = fixture.componentInstance;
      fixture.detectChanges();
      await form.save();
      expect(api.post).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(350);
      fixture.detectChanges();
      await form.save();
      expect(form.wizard.error).toContain('confirmed pay amount');
      form.setConfirmedPay('load-1', 400);
      await form.save();
      expect(api.post).toHaveBeenCalledWith(
        'settlements',
        expect.objectContaining({
          driverId: 'driver-1',
          lines: [expect.objectContaining({ loadId: 'load-1', amount: '400.00' })],
        }),
      );
      fixture.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('creates an invoice from its selected load after retrying initialization', async () => {
    await configureFormDialog({
      mode: FormMode.Create,
      values: {
        loadId: 'load-1',
        customerId: 'customer-1',
      },
    });
    api.get.mockReturnValue(throwError(() => new Error('Offline')));
    const form = TestBed.createComponent(InvoiceEditor).componentInstance;
    await form.save();
    expect(api.post).not.toHaveBeenCalled();
    api.get.mockReturnValue(
      of({
        data: {
          id: 'load-1',
          customerId: 'customer-1',
          loadNumber: 'L01',
          rate: '700',
          loadStop_load: [],
        },
      }),
    );
    form.load();
    expect(form.lines.length).toBe(1);
    await form.save();
    expect(api.post).toHaveBeenCalledWith(
      'invoices',
      expect.objectContaining({
        customerId: 'customer-1',
        lines: [expect.objectContaining({ loadId: 'load-1', rate: '700.00' })],
      }),
    );
  });

  it('cannot create a duplicate with a missing source identity', async () => {
    await configureFormDialog({ mode: FormMode.Duplicate });
    const form = TestBed.createComponent(LoadForm).componentInstance;
    expect(form.initializationError()).toContain('Choose a load');
    await form.save();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('cancels a stale schedule load and guards edits made before it arrives', async () => {
    await configureFormDialog({ mode: FormMode.Edit, recordId: 'schedule-1' });
    const first = new Subject<object>();
    const second = new Subject<object>();
    api.get.mockReturnValue(first);
    const fixture = TestBed.createComponent(MaintenanceScheduleForm);
    const form = fixture.componentInstance;
    api.get.mockReturnValue(second);
    form.load();
    expect(first.observed).toBe(false);
    form.form.controls.serviceType.setValue('My changes');
    form.form.markAsDirty();
    second.next({ data: { serviceType: 'Old record' } });
    expect(form.form.controls.serviceType.value).toBe('My changes');
    expect(form.error()).toContain('unsaved changes');
    await form.save();
    expect(api.patch).not.toHaveBeenCalled();
    fixture.destroy();
    expect(second.observed).toBe(false);
  });

  it('records payments, assigns loads, and reports unavailable uploads through the workflow', async () => {
    const actions = TestBed.inject(ActionsService);
    await configureFormDialog({
      mode: FormMode.Create,
      values: { invoiceId: 'invoice-1', ...{ amount: 250 } },
    });
    const payment = TestBed.createComponent(PaymentForm).componentInstance;
    payment.form.controls.method.setValue('ACH');
    await payment.save();
    expect(api.post).toHaveBeenCalledWith(
      'invoices/invoice-1/payments',
      expect.objectContaining({ amount: '250.00', method: 'ACH' }),
    );
    await configureFormDialog({ tripId: 'trip-1' });
    const assignment = TestBed.createComponent(AssignLoadForm).componentInstance;
    assignment.form.controls.loadId.setValue('load-1');
    await assignment.save();
    expect(api.post).toHaveBeenCalledWith('loads/load-1/dispatch', { tripId: 'trip-1' });
    await configureFormDialog({ mode: FormMode.Create });
    const document = TestBed.createComponent(DocumentForm).componentInstance;
    document.form.controls.type.setValue('OTHER');
    document.file = 'receipt.pdf';
    await document.save();
    expect(document.wizard.error).toContain('File storage is not configured');
  });
});
