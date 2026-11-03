import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { defer, Subject } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { ApiClient } from '../../data-access/http/api-client';
import { apiFixture } from '../../testing/api-fixture';
import { PerDiemPanel } from './per-diem-panel/per-diem-panel';
import { PerDiemEntry } from './per-diems.models';
import { PerDiemsService } from './per-diems.service';
import {
  CompanyPerDiemPolicyForm,
  DriverPerDiemPolicyForm,
  driverPolicyGroup,
  driverPolicyValue,
} from './policy-forms';
import { TripPerDiem } from './trip-per-diem/trip-per-diem';
const policy = {
  enabled: true,
  defaultDailyRate: '80',
  departureDayPercent: '75',
  fullDayPercent: '100',
  returnDayPercent: '75',
  requireOvernightTravel: true,
  autoSuggestOnTripCompletion: true,
  timezone: 'America/Chicago',
};
const entry: PerDiemEntry = {
  id: 'entry-1',
  companyId: 'company-1',
  driverId: 'driver-1',
  tripId: 'trip-1',
  date: '2026-10-20',
  dayType: 'DEPARTURE',
  baseRate: '80',
  percentage: '75',
  amount: '60',
  status: 'SUGGESTED',
  policySource: 'COMPANY_DEFAULT',
  driver: { id: 'driver-1', firstName: 'John', lastName: 'Miller' },
  trip: { id: 'trip-1', tripNumber: 'T-208' },
};
const page = {
  data: [entry],
  meta: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
  summary: { SUGGESTED: { count: 1, amount: '60' } },
};
let repo: Record<string, ReturnType<typeof vi.fn<(...args: any[]) => any>>>;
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
  repo = {
    list: vi.fn().mockResolvedValue(page),
    policy: vi.fn().mockResolvedValue(policy),
    savePolicy: vi.fn().mockResolvedValue(policy),
    approve: vi.fn().mockResolvedValue({ count: 1 }),
    revise: vi.fn().mockResolvedValue({ count: 1 }),
    create: vi.fn().mockResolvedValue(entry),
    edit: vi.fn().mockResolvedValue(entry),
    trip: vi.fn().mockResolvedValue({
      tripId: 'trip-1',
      driver: { id: 'driver-1', name: 'John Miller' },
      enabled: true,
      reason: null,
      entries: [entry],
      suggestedDays: 4,
      suggestedTotal: '280',
      actualStartDate: '2026-10-20T14:00:00Z',
      actualEndDate: '2026-10-23T20:00:00Z',
      timezone: 'America/Chicago',
    }),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: ApiClient, useFactory: apiFixture },
      {
        provide: ActionsService,
        useValue: { notify: vi.fn(), saved: new Subject<void>(), mutating: signal(false) },
      },
      provideRouter([]),
      providePrimeNG({ unstyled: true }),
      {
        provide: PerDiemsService,
        useValue: Object.fromEntries(
          Object.keys(repo).map((key) => [
            key,
            (...args: unknown[]) => defer(() => repo[key](...args)),
          ]),
        ),
      },
      {
        provide: AuthStore,
        useValue: { company: signal({ id: 'company-1' }), user: signal({ role: 'OWNER' }) },
      },
    ],
  });
});
describe('per diem policy and review UI', () => {
  it('loads and saves company policy, rejecting zero rates and invalid percentages', async () => {
    const fixture = TestBed.createComponent(CompanyPerDiemPolicyForm);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 360));
    const c = fixture.componentInstance;
    expect(c.form.getRawValue().defaultDailyRate).toBe(80);
    c.form.patchValue({ defaultDailyRate: 0 });
    await c.save();
    expect(repo['savePolicy']).not.toHaveBeenCalled();
    c.form.patchValue({ defaultDailyRate: 85, departureDayPercent: 101 });
    await c.save();
    expect(repo['savePolicy']).not.toHaveBeenCalled();
    c.form.patchValue({ departureDayPercent: 75 });
    await c.save();
    expect(repo['savePolicy']).toHaveBeenCalledWith(
      expect.objectContaining({ defaultDailyRate: '85.00' }),
    );
    expect(fixture.nativeElement.textContent).toContain(
      'Tax treatment should be verified separately',
    );
  });
  it('defaults to inheritance, validates custom values and clears them when inheriting again', () => {
    const group = driverPolicyGroup(new FormBuilder());
    expect(group.valid).toBe(true);
    expect(driverPolicyValue(group.getRawValue()).customDailyRate).toBeNull();
    group.patchValue({ policyMode: 'CUSTOM' });
    expect(group.invalid).toBe(true);
    group.patchValue({ customDailyRate: 75 });
    expect(group.valid).toBe(true);
    group.patchValue({ customReturnDayPercent: 101 });
    expect(group.invalid).toBe(true);
    group.patchValue({ policyMode: 'COMPANY_DEFAULT' });
    expect(driverPolicyValue(group.getRawValue())).toMatchObject({
      policyMode: 'COMPANY_DEFAULT',
      customDailyRate: null,
      customReturnDayPercent: null,
    });
  });
  it('renders the read-only company summary and custom override controls', async () => {
    const fixture = TestBed.createComponent(DriverPerDiemPolicyForm);
    const group = driverPolicyGroup(new FormBuilder());
    fixture.componentRef.setInput('form', group);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 360));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('$80.00');
    expect(fixture.nativeElement.querySelector('#customDailyRate')).toBeNull();
    group.patchValue({ policyMode: 'CUSTOM' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#customDailyRate')).not.toBeNull();
  });
  it('edits decimal strings in controls and submits the policy without inherited values', () => {
    const config = {
      enabled: true,
      policyMode: 'CUSTOM' as const,
      customDailyRate: '75',
      customDepartureDayPercent: '75',
      customFullDayPercent: '100',
      customReturnDayPercent: '75',
    };
    const form = driverPolicyGroup(new FormBuilder(), config);
    expect(form.controls.customDailyRate.value).toBe(75);
    expect(driverPolicyValue(form.getRawValue()).customDailyRate).toBe('75.00');
    expect(config.customDailyRate).toBe('75');
  });
  it('shows trip days, totals, and a subtle missing-dates state', async () => {
    const fixture = TestBed.createComponent(TripPerDiem);
    fixture.componentRef.setInput('tripId', 'trip-1');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 360));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('4 suggested days');
    expect(fixture.nativeElement.textContent).toContain('$280.00');
    repo['trip'].mockResolvedValueOnce({
      ...fixture.componentInstance.summary(),
      entries: [],
      suggestedDays: 0,
      reason: 'MISSING_ACTUAL_DATES',
    });
    fixture.componentInstance.load();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Record actual trip start and end dates');
    repo['trip'].mockResolvedValueOnce({
      ...fixture.componentInstance.summary(),
      enabled: false,
      reason: 'DISABLED',
    });
    fixture.componentInstance.load();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('section')).toBeNull();
  });
  it('renders saved calculations, bulk approves and refreshes after success', async () => {
    const fixture = TestBed.createComponent(PerDiemPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 360));
    const c = fixture.componentInstance;
    c.review([entry]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('$60.00');
    expect(c.canApprove()).toBe(true);
    expect(fixture.nativeElement.textContent).not.toContain('Reject selected');
    expect(fixture.nativeElement.querySelector('#rejection-reason')).toBeNull();
    await c.approve();
    expect(repo['approve']).toHaveBeenCalledWith(['entry-1']);
    expect(c.reviewOpen).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 360));
    expect(repo['list']).toHaveBeenCalledTimes(2);
  });
  it('keeps the review open after approval fails and supports retrying', async () => {
    const fixture = TestBed.createComponent(PerDiemPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 360));
    const c = fixture.componentInstance;
    c.review([entry]);
    repo['approve'].mockRejectedValueOnce(new Error('Entry is reserved.'));
    await c.approve();
    expect(c.reviewOpen).toBe(true);
    expect(c.error()).toBe('Entry is reserved.');
    await c.approve();
    expect(repo['approve']).toHaveBeenLastCalledWith(['entry-1']);
    expect(c.reviewOpen).toBe(false);
  });
  it('prevents bulk approval of mixed or settled entries and never posts a client amount', async () => {
    const fixture = TestBed.createComponent(PerDiemPanel);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 360));
    const c = fixture.componentInstance;
    c.review([entry, { ...entry, id: 'settled', status: 'SETTLED', settlementId: 's-1' }]);
    expect(c.canApprove()).toBe(false);
    await c.approve();
    expect(repo['approve']).not.toHaveBeenCalled();
    c.manual();
    c.form.patchValue({
      driverId: 'driver-1',
      date: new Date(2026, 9, 20),
      baseRate: 80,
      percentage: 75,
    });
    await c.saveManual();
    expect(repo['create']).toHaveBeenCalledWith({
      driverId: 'driver-1',
      tripId: undefined,
      date: '2026-10-20',
      baseRate: '80',
      percentage: '75',
      notes: '',
    });
  });
});
