import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { DataTable } from './data-table';
import { LoadTable } from '../../features/loads/load-table/load-table';
import { ActionsService } from '../../core/services/actions.service';
import { expenseColumns } from './domain-columns';
import { expenseRow } from '../utils/view-rows';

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

  it('emits real column names from header clicks and preserves the backend row order', async () => {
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
    fixture.detectChanges();
    expect(sorted).toHaveBeenLastCalledWith({ sortBy: 'amount', sortOrder: 'asc' });
    expect(
      [...fixture.nativeElement.querySelectorAll('tbody tr')].map((r: any) => r.textContent.trim()),
    ).toEqual(['$900.00', '$3.00']);
    fixture.componentRef.setInput('sort', { sortBy: 'amount', sortOrder: 'asc' });
    fixture.detectChanges();
    header.click();
    expect(sorted).toHaveBeenLastCalledWith({ sortBy: 'amount', sortOrder: 'desc' });
    fixture.componentRef.setInput('sort', { sortBy: 'amount', sortOrder: 'desc' });
    fixture.detectChanges();
    expect(header.getAttribute('aria-sort')).toBe('descending');
    fixture.componentInstance.clearFilters();
    expect(sorted).toHaveBeenLastCalledWith({});
  });

  it('uses the same backend sort contract for the dedicated loads table', async () => {
    const fixture = TestBed.createComponent(LoadTable);
    fixture.componentRef.setInput('serverPaged', true);
    const sorted = vi.fn();
    fixture.componentInstance.sortChange.subscribe(sorted);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.nativeElement.querySelectorAll('th')[4].click();
    expect(sorted).toHaveBeenLastCalledWith({ sortBy: 'rate', sortOrder: 'asc' });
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
        loadId: 'load-1',
        load: { loadNumber: 'L-101' },
        tripId: 'trip-1',
        trip: { tripNumber: 'T-101' },
        trailer: { unitNumber: 'TR-5' },
      }),
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    const text = fixture.nativeElement.querySelector('tbody').textContent;
    for (const label of ['Tolls', 'Tollway', 'L-101', 'T-101', 'TR-5', '$900.00', 'Recorded'])
      expect(text).toContain(label);
    expect(text).not.toContain('[object Object]');
    expect(fixture.nativeElement.querySelector('a[href="/loads/load-1"]').textContent.trim()).toBe(
      'L-101',
    );
  });
});
