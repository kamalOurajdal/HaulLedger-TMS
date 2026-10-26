import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { providePrimeNG } from 'primeng/config';
import { WorkspaceRepository } from '../../data-access/http/workspace.repository';
import { PerDiemStore } from '../../features/per-diems/per-diem.store';
import { TruckForm } from '../../features/trucks/truck-form/truck-form';
import { TrucksService } from '../../features/trucks/trucks.service';
import { ActionsService } from '../services/actions.service';

const existing = {
  id: 'truck-42',
  unitNumber: '42',
  vin: '1M8GDM9AXKP042788',
  year: 2021,
  make: 'Volvo',
  model: 'VNL',
  plate: 'ABC123',
  state: 'TX',
  status: 'MAINTENANCE',
  odometer: '123456',
  registrationExpiration: '2027-03-15T00:00:00.000Z',
  inspectionExpiration: '2027-04-16T00:00:00.000Z',
  insuranceExpiration: '2027-05-17T00:00:00.000Z',
  currentLocation: 'Dallas',
  averageMpg: '7.2',
};

function setup(title: 'Add Truck' | 'Edit Truck') {
  const actions = {
    title: signal(title),
    context: title === 'Edit Truck' ? existing.id : '',
    close: vi.fn(),
    finish: vi.fn().mockResolvedValue(undefined),
  };
  const workspace = {
    repository: {
      all: (key: string) => (key === 'trucks' ? [existing] : []),
      selectors: signal({}),
    },
    trucks: () => [existing],
    trailers: () => [],
    trips: () => [],
    drivers: () => [],
    loads: () => [],
    invoices: () => [],
    getDriver: () => undefined,
    driverDefaults: () => ({ defaultPerDiemRate: 69 }),
    id: () => 'new-truck',
    company: () => ({ id: 'company-1' }),
    addTruck: vi.fn(async (row) => row),
    saveTruck: vi.fn(async (_id, row) => row),
  };
  TestBed.configureTestingModule({
    imports: [TruckForm],
    providers: [
      providePrimeNG({ unstyled: true }),
      { provide: PerDiemStore, useValue: {} },
      { provide: ActionsService, useValue: actions },
      { provide: TrucksService, useValue: workspace },
      { provide: WorkspaceRepository, useValue: {} },
    ],
  });
  const fixture = TestBed.createComponent(TruckForm);
  fixture.detectChanges();
  return { fixture, form: fixture.componentInstance, actions, workspace };
}

describe('Truck master data forms', () => {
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
  });

  for (const title of ['Add Truck', 'Edit Truck'] as const) {
    it(`${title} exposes only Vehicle, Compliance, and Review with editable grouped summaries`, () => {
      const { fixture, form } = setup(title);
      expect(
        Array.from(fixture.nativeElement.querySelectorAll('[role="tab"]'), (tab: any) =>
          tab.textContent.trim(),
        ),
      ).toEqual(['1. Vehicle', '2. Compliance', '3. Review']);
      expect(form.sections[0].fields.map((field) => field.label)).toEqual([
        'Unit Number',
        'VIN',
        'Year',
        'Make',
        'Model',
        'License Plate',
        'Plate State',
        'Status',
        'Current Odometer',
      ]);
      expect(Object.keys(form.form.controls)).toHaveLength(12);
      form.form.patchValue({
        unitNumber: '42',
        year: 2021,
        make: 'Volvo',
        model: 'VNL',
        plate: 'ABC123',
        state: 'TX',
      });
      form.wizard.go(2);
      fixture.detectChanges();
      const review = fixture.nativeElement.querySelector('.review-grid') as HTMLElement;
      expect(review.textContent).toContain('Vehicle Information');
      expect(review.textContent).toContain('2021 / Volvo / VNL');
      expect(review.textContent).toContain('ABC123 / TX');
      (review.querySelector('[aria-label="Edit Compliance"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(form.wizard.step()).toBe(1);
      expect(form.form.controls['unitNumber'].value).toBe('42');
      form.wizard.go(2);
      fixture.detectChanges();
      (
        review.querySelector('[aria-label="Edit Vehicle Information"]') as HTMLButtonElement
      ).click();
      expect(form.wizard.step()).toBe(0);
    });
  }

  it('requires unit number and status while allowing all optional fields to stay blank', async () => {
    const { form, workspace } = setup('Add Truck');
    expect(form.form.controls['status'].value).toBe('AVAILABLE');
    expect(form.form.valid).toBe(false);
    form.form.controls['unitNumber'].setValue('42');
    expect(form.form.valid).toBe(true);
    form.form.controls['status'].setValue('');
    await form.save();
    expect(workspace.addTruck).not.toHaveBeenCalled();
    form.form.controls['status'].setValue('AVAILABLE');
    await form.save();
    expect(await workspace.addTruck.mock.results[0].value).toEqual({
      unitNumber: '42',
      status: 'AVAILABLE',
      registrationExpiration: null,
      inspectionExpiration: null,
      insuranceExpiration: null,
    });
  });

  it('retains numeric business rules without making year or odometer required', () => {
    const { form } = setup('Add Truck');
    form.form.patchValue({ unitNumber: '42', year: 1800, odometer: -1 });
    expect(form.form.controls['year'].invalid).toBe(true);
    expect(form.form.controls['odometer'].invalid).toBe(true);
    form.form.controls['year'].setValue(2021.5);
    expect(form.form.controls['year'].invalid).toBe(true);
    form.form.patchValue({ year: null, odometer: 0 });
    expect(form.form.valid).toBe(true);
  });

  it('prefills edit values, formats compliance dates, and saves only master data', async () => {
    const { fixture, form, workspace } = setup('Edit Truck');
    expect(form.form.controls['registrationExpiration'].value).toEqual(new Date(2027, 2, 15));
    form.wizard.go(2);
    fixture.detectChanges();
    const review = fixture.nativeElement.querySelector('.review-grid').textContent;
    expect(review).toContain('Mar 15, 2027');
    expect(review).toContain('123,456 mi');
    expect(review).not.toContain('Dallas');
    form.form.controls['insuranceExpiration'].setValue(new Date(2028, 5, 18));
    await form.save();
    expect(workspace.saveTruck.mock.calls[0][0]).toBe(existing.id);
    const payload = await workspace.saveTruck.mock.results[0].value;
    expect(payload).toMatchObject({
      unitNumber: '42',
      year: 2021,
      status: 'MAINTENANCE',
      odometer: '123456.00',
      registrationExpiration: '2027-03-15T00:00:00.000Z',
      insuranceExpiration: '2028-06-18T00:00:00.000Z',
    });
    for (const key of [
      'location',
      'currentLocation',
      'mpg',
      'averageMpg',
      'driverId',
      'trailerId',
      'maintenance',
    ]) {
      expect(payload).not.toHaveProperty(key);
      expect(workspace.saveTruck.mock.calls[0][1]).not.toHaveProperty(key);
    }
  });
});
