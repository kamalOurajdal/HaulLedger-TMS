import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { ActionsService } from '../../core/services/actions.service';
import { LoadTable } from '../../features/loads/load-table/load-table';
import { expenseRow } from '../utils/view-rows';
import { DataTable } from './data-table';
import { expenseColumns } from './domain-columns';

describe('backend table sorting', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        providePrimeNG({ unstyled: true }),
        { provide: ActionsService, useValue: {} },
      ],
    }),
  );

  it('emits resource sort keys and preserves the backend row order', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('columns', [{ field: 'amount', label: 'Amount', type: 'money' }]);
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

  it('uses the same backend sort contract for the dedicated loads table', async () => {
    const fixture = TestBed.createComponent(LoadTable);
    fixture.componentRef.setInput('serverPaged', true);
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
      expenseRow({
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
      }),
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
});
