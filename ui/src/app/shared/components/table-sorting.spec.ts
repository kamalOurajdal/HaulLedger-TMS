import { provideFormDialog } from '../../testing/form-dialog';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { ActionsService } from '../../core/services/actions.service';
import { DataTable } from './data-table';
import { driverColumns, expenseColumns, loadColumns, tripColumns } from './domain-columns';

describe('backend table sorting', () => {
  it('reads trip metrics from nested financials while preserving backend sort keys', () => {
    const trip = { financials: { totalMiles: '125.50', margin: '-32.10' } };
    const miles = tripColumns.find((column) => column.field === 'totalMiles')!;
    const margin = tripColumns.find((column) => column.field === 'margin')!;
    expect(miles.valueGetter!(trip)).toBe('125.50');
    expect(margin.valueGetter!(trip)).toBe('-32.10');
    expect(miles.valueGetter!({ financials: { totalMiles: null } })).toBeNull();
  });
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        ...provideFormDialog(false),
        provideRouter([]),
        providePrimeNG({ unstyled: true }),
        { provide: ActionsService, useValue: {} },
      ],
    }),
  );

  it('emits resource sort keys and preserves the backend row order', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('columns', [
      { field: 'amount', label: 'Amount', type: 'money', sortable: true },
    ]);
    fixture.componentRef.setInput('serverSorted', true);
    fixture.componentRef.setInput('rows', [{ amount: '900.00' }, { amount: '3.00' }]);
    const sorted = vi.fn();
    fixture.componentInstance.sortChange.subscribe(sorted);
    fixture.detectChanges();
    await fixture.whenStable();
    const header = fixture.nativeElement.querySelector('th') as HTMLElement;
    header.click();
    expect(sorted).not.toHaveBeenCalled();
    fixture.componentInstance.applyResourceFilters({
      filters: [],
      sortBy: 'amount',
      sortOrder: 'asc',
    });
    expect(sorted).toHaveBeenLastCalledWith({ sortBy: 'amount', sortOrder: 'asc' });
    expect(
      [...fixture.nativeElement.querySelectorAll('tbody tr')].map((r: HTMLElement) =>
        r.textContent?.trim(),
      ),
    ).toEqual(['$900.00', '$3.00']);
    expect(header.getAttribute('aria-sort')).toBeNull();
  });

  it('uses resource sort keys for load domain columns', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('columns', loadColumns);
    fixture.componentRef.setInput('resource', 'loads');
    fixture.componentRef.setInput('serverSorted', true);
    const sorted = vi.fn();
    fixture.componentInstance.sortChange.subscribe(sorted);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.nativeElement.querySelectorAll('th')[4].click();
    expect(sorted).not.toHaveBeenCalled();
    fixture.componentInstance.applyResourceFilters({
      filters: [],
      sortBy: 'rate',
      sortOrder: 'asc',
    });
    expect(sorted).toHaveBeenLastCalledWith({ filters: '', sortBy: 'rate', sortOrder: 'asc' });
  });

  it('renders expense relation labels, fallback description, and status without object strings', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('columns', expenseColumns);
    fixture.componentRef.setInput('rows', [
      {
        id: 'expense-1',
        description: null,
        date: '2026-10-28',
        amount: '900.00',
        paidBy: 'COMPANY',
        category: { name: 'Tolls' },
        vendor: { name: 'Tollway' },
        tripId: 'trip-1',
        trip: { tripNumber: 'T-101' },
        trailer: { unitNumber: 'TR-5' },
      },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    const text = fixture.nativeElement.querySelector('tbody').textContent;
    for (const label of ['Tolls', 'Tollway', 'T-101', 'TR-5', '$900.00', 'Recorded'])
      expect(text).toContain(label);
    expect(text).not.toContain('[object Object]');
    expect(fixture.nativeElement.querySelector('a[href="/trips/trip-1"]').textContent.trim()).toBe(
      'T-101',
    );
  });
  it('renders a load assignment and links to its trip ID', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('columns', loadColumns);
    fixture.componentRef.setInput('resource', 'loads');
    fixture.componentRef.setInput('rows', [
      {
        id: 'load-1',
        loadNumber: 'L-1',
        assignment: {
          tripId: 'trip-uuid',
          status: 'COMPLETED',
          trip: { id: 'trip-uuid', tripNumber: 'T-1003' },
        },
      },
      { id: 'load-2', loadNumber: 'L-2', assignment: null },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    const link = fixture.nativeElement.querySelector('a[href="/trips/trip-uuid"]');
    expect(link?.textContent.trim()).toBe('T-1003');
    expect(fixture.nativeElement.querySelectorAll('a[href^="/trips/"]')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('a[href="/trips/T-1003"]')).toBeNull();
  });

  it('renders driver API rows and links the single current trip by its ID', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('columns', driverColumns);
    fixture.componentRef.setInput('rows', [
      {
        id: 'driver-1',
        firstName: 'Alex',
        lastName: 'Smith',
        status: 'ACTIVE',
        engagementType: 'EMPLOYEE',
        currentTrip: { id: 'trip-uuid', tripNumber: 'T-1003', truck: { unitNumber: 'Truck-7' } },
        financials: { stats: { loads: 12, miles: '3456.5' } },
        defaultPayMethod: 'PER_MILE',
        defaultPayRate: '0.65',
        compliance: 'Valid',
      },
      { id: 'driver-2', firstName: 'Sam', status: 'ACTIVE', currentTrip: null },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    for (const label of [
      'Alex Smith',
      'Truck-7',
      'T-1003',
      '12',
      '3,456.5',
      '$0.65 / mile',
      'Valid',
    ])
      expect(rows[0].textContent).toContain(label);
    expect(rows[0].textContent).not.toContain('[object Object]');
    expect(rows[1].textContent).toContain('Available');
    expect(rows[1].querySelector('a[href^="/trips/"]')).toBeNull();
    expect(rows[0].querySelector('a[href="/trips/trip-uuid"]').textContent.trim()).toBe('T-1003');
    expect(rows[0].querySelector('a[href="/drivers/driver-1"]').textContent.trim()).toBe(
      'Alex Smith',
    );
  });
});
