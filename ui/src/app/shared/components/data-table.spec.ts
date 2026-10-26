import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { ColumnFilter, Table } from 'primeng/table';
import { AuthStore } from '../../core/auth/auth-store';
import { WorkspaceService } from '../../core/services/workspace.service';
import { WorkspaceRepository } from '../../data-access/http/workspace.repository';
import { workspaceFixture } from '../../testing/workspace-fixture';
import { DataTable } from './data-table';

// Exercise the actual PrimeNG table so filtering and the shared wrapper stay compatible.
describe('DataTable column menus', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DataTable],
      providers: [
        { provide: AuthStore, useValue: { company: signal(null), user: signal(null) } },
        provideRouter([]),
        { provide: WorkspaceRepository, useFactory: workspaceFixture },
        providePrimeNG({ unstyled: true }),
        { provide: WorkspaceService, useValue: {} },
      ],
    });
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
    const repository = TestBed.inject(WorkspaceRepository);
    await repository.route('invoices');
    const fixture = TestBed.createComponent(DataTable);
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
    expect(repository.setColumnFilters).toHaveBeenCalledWith(expect.stringContaining('Alpha'));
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
