import { signal } from '@angular/core';
import { workspaceFixture } from './testing/workspace-fixture';
import { WorkspaceRepository } from './data-access/http/workspace.repository';
import { ApiClient } from './data-access/http/api-client';
import { AuthStore } from './core/auth/auth-store';
import { PerDiemRepository } from './data-access/http/per-diem.repository';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { providePrimeNG } from 'primeng/config';
import { MessageService, ConfirmationService } from 'primeng/api';
import { navigation } from './core/layout/sidebar';
import { routes } from './app.routes';
// Exercise real route templates, including lazy-loaded PrimeNG components.
describe('HaulLedger route templates', () => {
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
        provideRouter(routes),
        { provide: WorkspaceRepository, useFactory: workspaceFixture },
        {
          provide: ApiClient,
          useValue: {
            read: vi.fn().mockResolvedValue({ data: [] }),
            command: vi.fn().mockResolvedValue({}),
          },
        },
        {
          provide: AuthStore,
          useValue: {
            initialize: vi.fn().mockResolvedValue(undefined),
            authenticated: signal(true),
            user: signal({ id: 'owner', role: 'OWNER', firstName: 'Alex', lastName: 'Test' }),
            company: signal({ id: 'company-summit', name: 'Summit', onboardingStep: 0 }),
            initials: signal('AT'),
          },
        },
        {
          provide: PerDiemRepository,
          useValue: {
            list: vi.fn().mockResolvedValue({ data: [], meta: { total: 0 }, summary: {} }),
            effective: vi.fn().mockResolvedValue({ enabled: false, dailyRate: 0 }),
            trip: vi.fn().mockResolvedValue({ enabled: false, entries: [] }),
          },
        },
        providePrimeNG({ unstyled: true }),
        MessageService,
        ConfirmationService,
      ],
    });
  });
  const pages: [string, string][] = [
    ['/dashboard', 'Welcome, Alex'],
    ['/loads', 'Loads'],
    ['/loads/analyze', 'Should I take this load?'],
    ['/loads/HL-1058', 'Load HL-1058'],
    ['/inbox', 'Your inbox, organized'],
    ['/expenses', 'Expenses'],
    ['/trips', 'Trips'],
    ['/trips/T-104', 'Trip T-104'],
    ['/trailers', 'Trailers'],
    ['/trailers/TR-8', 'Trailer 08'],
    ['/drivers/1', 'John Miller'],
    ['/expenses/EX-201', 'Diesel purchase'],
    ['/fuel', 'Fuel'],
    ['/fuel/FT-301', 'Dallas, TX'],
    ['/customers', 'Customers'],
    ['/customers/C-001', 'TQL'],
    ['/vendors', 'Vendors'],
    ['/vendors/V-001', 'Love’s Travel Stop'],
    ['/invoices', 'Invoices'],
    ['/invoices/INV-1092', 'INV-1092'],
    ['/settlements', 'Driver settlements'],
    ['/settlements/ST-701', 'Settlement ST-701'],
    ['/per-diems', 'Per diems'],
    ['/documents', 'Documents'],
    ['/trucks', 'Your fleet'],
    ['/trucks/01', 'Truck 01'],
    ['/drivers', 'Drivers'],
    ['/maintenance', 'Maintenance'],
    ['/profitability', 'Profitability'],
    ['/payments', 'Payments'],
    ['/reports', 'Reports'],
    ['/integrations', 'Integrations'],
    ['/settings', 'Settings'],
    ['/onboarding', 'Your company'],
    ['/does-not-exist', "Let's get you back on the road."],
  ];
  for (const [url, heading] of pages) {
    it(`renders ${url}`, async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);
      expect(harness.routeNativeElement?.textContent).toContain(heading);
    });
  }
  it('redirects the root route to overview', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(TestBed.inject(Router).url).toBe('/dashboard');
    expect(harness.routeNativeElement?.textContent).toContain('Welcome, Alex');
  });
  it('keeps reporting navigation focused on available pages', () => {
    expect(navigation.every((group) => group.items.length > 0)).toBe(true);
    expect(navigation.find((group) => group.label === 'Reporting')?.items).toEqual([
      ['Reports', 'reports', 'pi-chart-bar'],
    ]);
  });
  // Regression coverage: retired URLs must use the ordinary not-found page.
  for (const url of ['/ifta', '/ifta/quarters/retired']) {
    it(`handles retired route ${url} without loading data`, async () => {
      const harness = await RouterTestingHarness.create(url);
      expect(harness.routeNativeElement?.textContent).toContain("Let's get you back on the road.");
      expect(TestBed.inject(WorkspaceRepository).route).not.toHaveBeenCalled();
      expect(TestBed.inject(ApiClient).read).not.toHaveBeenCalled();
    });
  }
  it('shows missing-record states', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/loads/missing');
    expect(harness.routeNativeElement?.textContent).toContain('Load not found');
    await harness.navigateByUrl('/trips/missing');
    expect(harness.routeNativeElement?.textContent).toContain('Trip not found');
  });
});
