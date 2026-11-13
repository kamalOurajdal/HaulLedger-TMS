import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ApiClient } from '../../data-access/http/api-client';
import { Reports } from '../../features/reports/reports';
import { Profitability } from '../../features/profitability/profitability';
import { ExpenseCategories } from '../../features/expense-categories/expense-categories';
import { ExpenseCategoriesActions } from '../../features/expense-categories/expense-categories-actions';
import { provideFormDialog } from '../../testing/form-dialog';
import { DataTable } from './data-table';
import {
  filterQuery,
  sanitizeFilterValue,
  valueFromFilterQuery,
} from './resource-filters/resource-filter-state';

const page = { data: [], meta: { page: 1, pageSize: 25, total: 0, totalPages: 0 } };

describe('database-backed sort controls', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        ...provideFormDialog(false),
        ExpenseCategoriesActions,
        { provide: AuthStore, useValue: { company: signal({ id: 'company-1' }) } },
        { provide: ApiClient, useValue: { get: vi.fn(() => of(page)) } },
        { provide: ActionsService, useValue: { saved: new Subject<void>() } },
      ],
    }),
  );

  it('drops obsolete computed preferences and migrates valid legacy sort keys', () => {
    expect(
      sanitizeFilterValue(AppRessource.TRIPS, { filters: [], sortBy: 'margin', sortOrder: 'asc' })
        .sortBy,
    ).toBe('createdAt');
    expect(
      sanitizeFilterValue(AppRessource.EXPENSES, {
        filters: [],
        sortBy: 'report.amount',
        sortOrder: 'asc',
      }).sortBy,
    ).toBe('amount');
    expect(sanitizeFilterValue(AppRessource.EXPENSES, { sortBy: 123 }).sortBy).toBe('createdAt');
    expect(
      sanitizeFilterValue(AppRessource.MAINTENANCE, {
        filters: [{ field: 'cost', operator: 'gt', value: 100 }],
        sortBy: 'cost',
      }).filters,
    ).toEqual([]);
    expect(valueFromFilterQuery(AppRessource.INVOICES, { sortBy: 'balance' }).sortBy).toBe(
      'createdAt',
    );
    expect(
      filterQuery(AppRessource.TRIPS, { filters: [], sortBy: 'margin', sortOrder: 'asc' }).sortBy,
    ).toBe('createdAt');
  });

  it('requires explicit database sort support on report columns and leaves computed values visible', () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('columns', [
      { field: 'name', label: 'Record', sortable: true },
      { field: 'margin', label: 'Margin', type: 'money' },
    ]);
    expect(fixture.componentInstance.sortOptions()?.map((option) => option.value)).toEqual([
      'createdAt',
      'name',
    ]);
    expect(fixture.componentInstance.columns().map((column) => column.field)).toContain('margin');
    const emit = vi.fn();
    fixture.componentInstance.sortChange.subscribe(emit);
    fixture.componentInstance.applyResourceFilters({
      filters: [],
      sortBy: 'margin',
      sortOrder: 'asc',
    });
    expect(emit).toHaveBeenCalledWith({ sortBy: 'createdAt', sortOrder: 'asc' });
  });

  it('keeps only database-backed sorting in every report preview', () => {
    const reports = TestBed.runInInjectionContext(() => new Reports());
    const cases: Record<string, string[]> = {
      Loads: ['name', 'revenue', 'miles'],
      'Truck Performance': ['name'],
      'Driver Performance': ['name'],
      'Customer Revenue': ['name'],
      Mileage: ['name'],
      Fuel: ['date', 'vendor', 'amount', 'gallons'],
      Maintenance: ['date', 'description', 'vendor'],
      'Expense Summary': ['date', 'description', 'vendor', 'amount'],
    };
    for (const [name, fields] of Object.entries(cases)) {
      // Exercise the real preview mapping, including calculated columns.
      (reports as any).display(name, page);
      expect(
        reports.reportColumns.filter((column) => column.sortable).map((column) => column.field),
      ).toEqual(fields);
    }
  });

  it('preserves profitability metrics while removing their sort controls', () => {
    const screen = TestBed.runInInjectionContext(() => new Profitability());
    for (const scope of ['Trips', 'Trucks', 'Customers']) {
      screen.changeScope(scope);
      const columns = screen.columns();
      expect(columns.some((column) => column.field === 'revenue')).toBe(true);
      expect(columns.filter((column) => column.sortable).map((column) => column.field)).toEqual(
        scope === 'Trips' ? ['name', 'startDate', 'endDate', 'truck', 'driver'] : ['name'],
      );
    }
  });

  it('does not hide or reorder category children whose parents are outside the current page', () => {
    const get = TestBed.inject(ApiClient).get as ReturnType<typeof vi.fn>;
    const rows = [
      { id: 'child', parentId: 'outside', name: 'Child', sortOrder: 99 },
      { id: 'parent', name: 'Parent', sortOrder: 1 },
    ];
    get.mockReturnValue(of({ ...page, data: rows }));
    const screen = TestBed.runInInjectionContext(() => new ExpenseCategories());
    TestBed.tick();
    expect(screen.ordered().map((row) => row.category.id)).toEqual(['child', 'parent']);
  });
});
