import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Menu } from 'primeng/menu';
import { of } from 'rxjs';
import { LifecycleRepository } from '../../data-access/http/lifecycle.repository';
import { ColumnFilter, Table } from 'primeng/table';
import { AuthStore } from '../../core/auth/auth-store';
import { DataTable } from './data-table';

// Exercise the actual PrimeNG table so filtering and the shared wrapper stay compatible.
describe('DataTable column menus', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DataTable],
      providers: [
        ConfirmationService,
        MessageService,
        { provide: AuthStore, useValue: { company: signal(null), user: signal(null) } },
        provideRouter([]),
        providePrimeNG({ unstyled: true }),
      ],
    });
  });

  it('combines the row action with clickable lifecycle actions and uses the source record', async () => {
    TestBed.overrideProvider(AuthStore, {
      useValue: {
        company: signal({ id: 'company-1' }),
        user: signal({ role: 'OWNER' }),
      },
    });
    const execute = vi.fn(() => of({}));
    TestBed.overrideProvider(LifecycleRepository, { useValue: { execute } });
    const fixture = TestBed.createComponent(DataTable);
    const row = {
      id: 'load-1',
      loadNumber: 'L-101',
      lifecycle: {
        delete: { allowed: true, reasons: [] },
        cancel: {
          allowed: false,
          reasons: [{ code: 'DELIVERED', message: 'Load has been delivered.' }],
        },
      },
    };
    fixture.componentRef.setInput('resource', 'loads');
    fixture.componentRef.setInput('action', 'Edit');
    fixture.componentRef.setInput('rows', [row]);
    fixture.componentRef.setInput('columns', [{ field: 'loadNumber', label: 'Load #' }]);
    const activate = vi.fn();
    fixture.componentInstance.activate.subscribe(activate);
    fixture.detectChanges();
    await fixture.whenStable();
    const menus = fixture.debugElement.queryAll(By.directive(Menu));
    expect(menus).toHaveLength(1);
    const items = (menus[0].componentInstance as Menu).model!;
    expect(items.map((item) => item.label)).toEqual(['Edit', 'Delete', 'Cancel']);
    items[0].command?.({});
    expect(activate).toHaveBeenCalledWith(row);
    items[2].command?.({});
    expect(fixture.componentInstance.lifecycleActions.reasons()[0].message).toBe(
      'Load has been delivered.',
    );
    expect(execute).not.toHaveBeenCalled();
    items[1].command?.({});
    await fixture.whenStable();
    expect(execute).toHaveBeenCalledWith('loads', 'load-1', 'delete', {});
  });

  it('combines local text, numeric, status and date filters, then clears them', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('columns', [
      { field: 'name', label: 'Name' },
      { field: 'amount', label: 'Amount', type: 'money' },
      { field: 'status', label: 'Status', type: 'status' },
      { field: 'invoiceDate', label: 'Date', type: 'link', route: '/invoices', idField: 'id' },
      { field: 'note', label: 'Note', filter: false },
    ]);
    fixture.componentRef.setInput('rows', [
      { id: '1', name: 'Alpha', amount: '150', status: 'PAID', invoiceDate: '2026-10-23' },
      { id: '2', name: 'Alpha', amount: 50, status: 'PAID', invoiceDate: '2026-10-24' },
      { id: '3', name: 'Beta', amount: 200, status: 'DRAFT', invoiceDate: '2026-10-23' },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    const table = fixture.debugElement.query(By.directive(Table)).componentInstance as Table;
    expect(fixture.debugElement.queryAll(By.directive(ColumnFilter))).toHaveLength(0);
    const fields = fixture.componentInstance.filters().map((filter) => filter.field);
    table.filter('Alpha', fields[0], 'contains');
    table.filter(100, fields[1], 'gte');
    table.filter(['PAID'], fields[2], 'in');
    table.filter(new Date(2026, 9, 23), fields[3], 'dateIs');
    await new Promise((resolve) => setTimeout(resolve, 350));
    fixture.detectChanges();
    expect(table.filteredValue?.map((row: any) => row.id)).toEqual(['1']);
    expect(fixture.componentInstance.activeFilters()).toBe(4);
    fixture.componentInstance.clearFilters();
    fixture.detectChanges();
    expect(table.filteredValue).toBeNull();
    expect(fixture.componentInstance.activeFilters()).toBe(0);
  });

  it('renders column menus for server-filtered lists', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('serverFiltered', true);
    const filtered = vi.fn();
    fixture.componentInstance.columnFilters.subscribe(filtered);
    fixture.componentRef.setInput('columns', [
      { field: 'name', label: 'Name' },
      { field: 'amount', label: 'Amount', type: 'money' },
      { field: 'status', label: 'Status', type: 'status' },
      { field: 'invoiceDate', label: 'Date', type: 'date' },
      { field: 'note', label: 'Note', filter: false },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.debugElement.queryAll(By.directive(ColumnFilter))).toHaveLength(4);
    const table = fixture.debugElement.query(By.directive(Table)).componentInstance as Table;
    table.filter('Alpha', '__columnFilters.c0', 'contains');
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(filtered).toHaveBeenCalledWith(expect.stringContaining('Alpha'));
  });

  it('clears stale filters when a table changes its columns', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('columns', [{ field: 'name', label: 'Name' }]);
    fixture.componentRef.setInput('rows', [{ name: 'Alpha', amount: 12 }]);
    fixture.detectChanges();
    await fixture.whenStable();
    const table = fixture.debugElement.query(By.directive(Table)).componentInstance as Table;
    table.filter('Missing', '__columnFilters.c0', 'contains');
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(table.filteredValue).toHaveLength(0);
    fixture.componentRef.setInput('columns', [{ field: 'amount', label: 'Amount', type: 'money' }]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.activeFilters()).toBe(0);
    expect(table.filteredValue).toBeNull();
  });
});
