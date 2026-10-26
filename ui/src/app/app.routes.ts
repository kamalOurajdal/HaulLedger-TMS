import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth-guards';
import { unsavedChangesGuard } from './core/guards/unsaved-changes.guard';
import { workspaceResolver } from './core/guards/workspace-resolver';
const featureRoutes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  {
    path: 'dashboard',
    title: 'Dashboard · HaulLedger',
    loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
  },
  {
    path: 'loads',
    title: 'Loads · HaulLedger',
    loadComponent: () => import('./features/loads/loads').then((m) => m.Loads),
  },
  {
    path: 'loads/analyze',
    title: 'Analyzer · HaulLedger',
    loadComponent: () => import('./features/loads/analyze/analyze').then((m) => m.Analyzer),
  },
  {
    path: 'loads/:id',
    title: 'Load details · HaulLedger',
    loadComponent: () =>
      import('./features/loads/load-details/load-detail').then((m) => m.LoadDetail),
  },
  {
    path: 'inbox',
    title: 'Inbox · HaulLedger',
    loadComponent: () => import('./features/inbox/inbox').then((m) => m.Inbox),
  },
  {
    path: 'expenses',
    title: 'Expenses · HaulLedger',
    loadComponent: () => import('./features/expenses/expenses').then((m) => m.Expenses),
  },
  {
    path: 'documents',
    title: 'Documents · HaulLedger',
    loadComponent: () => import('./features/documents/documents').then((m) => m.Documents),
  },
  {
    path: 'trucks',
    title: 'Trucks · HaulLedger',
    loadComponent: () => import('./features/trucks/trucks').then((m) => m.Trucks),
  },
  {
    path: 'trucks/:id',
    title: 'Truck details · HaulLedger',
    loadComponent: () =>
      import('./features/trucks/truck-detail/truck-detail').then((m) => m.TruckDetail),
  },
  {
    path: 'drivers',
    title: 'Drivers · HaulLedger',
    loadComponent: () => import('./features/drivers/drivers').then((m) => m.Drivers),
  },
  {
    path: 'maintenance',
    title: 'Maintenance · HaulLedger',
    loadComponent: () =>
      import('./features/maintenance/maintenance').then((m) => m.MaintenancePage),
  },
  {
    path: 'profitability',
    title: 'Profitability · HaulLedger',
    loadComponent: () =>
      import('./features/profitability/profitability').then((m) => m.Profitability),
  },
  {
    path: 'payments',
    title: 'Payments · HaulLedger',
    loadComponent: () => import('./features/payments/payments').then((m) => m.Payments),
  },
  {
    path: 'reports',
    title: 'Reports · HaulLedger',
    loadComponent: () => import('./features/reports/reports').then((m) => m.Reports),
  },
  {
    path: 'integrations',
    title: 'Integrations · HaulLedger',
    loadComponent: () => import('./features/integrations/integrations').then((m) => m.Integrations),
  },
  {
    path: 'settings',
    title: 'Settings · HaulLedger',
    loadComponent: () => import('./features/settings/settings').then((m) => m.Settings),
  },
  {
    path: 'onboarding',
    title: 'Onboarding · HaulLedger',
    loadComponent: () => import('./features/onboarding/onboarding').then((m) => m.Onboarding),
  },
  {
    path: 'trips',
    title: 'Trips · HaulLedger',
    loadComponent: () => import('./features/trips/trips').then((m) => m.Trips),
  },
  {
    path: 'trips/:id',
    title: 'Trips · HaulLedger',
    loadComponent: () =>
      import('./features/trips/trip-detail/trip-detail').then((m) => m.TripDetail),
  },
  {
    path: 'expenses/:id',
    title: 'Expenses · HaulLedger',
    loadComponent: () =>
      import('./features/expenses/expense-detail/expense-detail').then((m) => m.ExpenseDetail),
  },
  {
    path: 'fuel',
    title: 'Fuel · HaulLedger',
    loadComponent: () => import('./features/fuel/fuel').then((m) => m.Fuel),
  },
  {
    path: 'fuel/:id',
    title: 'Fuel · HaulLedger',
    loadComponent: () =>
      import('./features/fuel/fuel-detail/fuel-detail').then((m) => m.FuelDetail),
  },
  {
    path: 'invoices',
    title: 'Invoices · HaulLedger',
    loadComponent: () => import('./features/invoices/invoices').then((m) => m.Invoices),
  },
  {
    path: 'invoices/:id',
    title: 'Invoices · HaulLedger',
    loadComponent: () =>
      import('./features/invoices/invoice-detail/invoice-detail').then((m) => m.InvoiceDetail),
  },
  {
    path: 'settlements',
    title: 'Settlements · HaulLedger',
    loadComponent: () => import('./features/settlements/settlements').then((m) => m.Settlements),
  },
  {
    path: 'settlements/:id',
    title: 'Settlements · HaulLedger',
    loadComponent: () =>
      import('./features/settlements/settlement-detail/settlement-detail').then(
        (m) => m.SettlementDetail,
      ),
  },
  {
    path: 'per-diems',
    title: 'Per-Diems · HaulLedger',
    loadComponent: () => import('./features/per-diems/per-diems').then((m) => m.PerDiems),
  },
  {
    path: 'trailers',
    title: 'Trailers · HaulLedger',
    loadComponent: () => import('./features/trailers/trailers').then((m) => m.Trailers),
  },
  {
    path: 'trailers/:id',
    title: 'Trailer details · HaulLedger',
    loadComponent: () =>
      import('./features/trailers/trailer-detail/trailer-detail').then((m) => m.TrailerDetail),
  },
  {
    path: 'customers',
    data: { kind: 'customers' },
    title: 'Customers · HaulLedger',
    loadComponent: () => import('./features/customers/customers').then((m) => m.Customers),
  },
  {
    path: 'customers/:id',
    data: { kind: 'customers' },
    title: 'Customers detail · HaulLedger',
    loadComponent: () =>
      import('./features/customers/customer-detail/customer-detail').then((m) => m.CustomerDetail),
  },
  {
    path: 'vendors',
    data: { kind: 'vendors' },
    title: 'Vendors · HaulLedger',
    loadComponent: () => import('./features/vendors/vendors').then((m) => m.Vendors),
  },
  {
    path: 'vendors/:id',
    data: { kind: 'vendors' },
    title: 'Vendors detail · HaulLedger',
    loadComponent: () =>
      import('./features/vendors/vendor-detail/vendor-detail').then((m) => m.VendorDetail),
  },
  {
    path: 'drivers/:id',
    title: 'Driver details · HaulLedger',
    loadComponent: () =>
      import('./features/drivers/driver-detail/driver-detail').then((m) => m.DriverDetail),
  },
  {
    path: '**',
    title: 'Page not found · HaulLedger',
    loadComponent: () => import('./shared/components/not-found').then((m) => m.NotFound),
  },
];

export const routes: Routes = [
  {
    path: 'signin',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/auth-page/auth-page').then((m) => m.AuthPage),
  },
  {
    path: 'signup',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/auth-page/auth-page').then((m) => m.AuthPage),
  },
  {
    path: '',
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    children: featureRoutes.map((route) =>
      route.loadComponent
        ? {
            ...route,
            canDeactivate: [unsavedChangesGuard],
            resolve: { workspace: workspaceResolver },
          }
        : route,
    ),
  },
];
