import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgModel } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { DatePicker } from 'primeng/datepicker';
import { Popover } from 'primeng/popover';
import { of } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ApiClient } from '../../data-access/http/api-client';
import { DataTable } from './data-table';
import { ResourceFiltersComponent } from './resource-filters/resource-filters';

// Exercise the actual PrimeNG table and the shared resource filter contract.
describe('DataTable resource controls', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DataTable],
      providers: [
        ConfirmationService,
        MessageService,
        {
          provide: AuthStore,
          useValue: {
            company: signal(null),
            user: signal(null),
            hasAccess: AuthStore.prototype.hasAccess,
          },
        },
        { provide: ApiClient, useValue: { get: vi.fn(() => of({ data: [] })) } },
        provideRouter([]),
        providePrimeNG({ unstyled: true }),
      ],
    });
  });

  it('opens row actions in a popover, passes the source row, and closes after selection', async () => {
    const fixture = TestBed.createComponent(DataTable);
    const row = { id: 'load-1', name: 'Load 1' };
    const clicked = vi.fn();
    fixture.componentRef.setInput('rows', [row]);
    fixture.componentRef.setInput('columns', [{ field: 'name', label: 'Name' }]);
    fixture.componentRef.setInput('actions', [
      { icon: 'pi pi-eye', tooltip: 'View details', onClick: clicked },
      { icon: 'pi pi-eye', tooltip: 'Another action', onClick: vi.fn() },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    const tr = fixture.nativeElement.querySelector('tbody tr');
    const rowClick = vi.fn();
    tr.addEventListener('click', rowClick);
    tr.querySelector('button[aria-label="Open actions menu"]').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const popover = fixture.debugElement.query(By.directive(Popover)).componentInstance as Popover;
    expect(popover.overlayVisible()).toBe(true);
    expect(document.body.querySelector('button[aria-label="Another action"]')).not.toBeNull();
    document.body.querySelector<HTMLButtonElement>('button[aria-label="View details"]')!.click();
    expect(clicked).toHaveBeenCalledExactlyOnceWith(row);
    expect(rowClick).not.toHaveBeenCalled();
    expect(popover.overlayVisible()).toBe(false);
    expect(fixture.nativeElement.querySelector('p-menu')).toBeNull();
  });

  it('dismisses outside clicks even when propagation is stopped and keeps inside clicks open', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('rows', [{ id: 'load-1' }]);
    fixture.componentRef.setInput('actions', [
      { icon: 'pi pi-eye', tooltip: 'View', onClick: vi.fn() },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('button[aria-label="Open actions menu"]');
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const menu = fixture.debugElement.query(By.directive(Popover)).componentInstance as Popover;
    menu.container!.click();
    expect(menu.overlayVisible()).toBe(true);
    trigger.click();
    expect(menu.overlayVisible()).toBe(false);
    fixture.detectChanges();
    await fixture.whenStable();
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.addEventListener('click', (event) => event.stopPropagation());
    try {
      outside.click();
      expect(menu.overlayVisible()).toBe(false);
    } finally {
      outside.remove();
    }
  });

  it('combines RBAC with row visibility and disabled state, and reacts to role changes', async () => {
    const user = signal<{ role: string } | null>({ role: 'ADMIN' });
    TestBed.overrideProvider(AuthStore, {
      useValue: { user, hasAccess: AuthStore.prototype.hasAccess },
    });
    const fixture = TestBed.createComponent(DataTable);
    const clicked = vi.fn();
    fixture.componentRef.setInput('rows', [
      { id: 'draft', status: 'DRAFT' },
      { id: 'paid', status: 'PAID' },
    ]);
    fixture.componentRef.setInput('actions', [
      {
        icon: 'pi pi-pencil',
        tooltip: 'Edit',
        allowedRoles: ['ADMIN'],
        visible: (row: { status: string }) => row.status === 'DRAFT',
        onClick: clicked,
      },
      {
        icon: 'pi pi-trash',
        tooltip: 'Delete',
        allowedRoles: ['ADMIN'],
        disabled: (row: { status: string }) => row.status === 'PAID',
        onClick: clicked,
      },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    const triggers = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
      'button[aria-label="Open actions menu"]',
    );
    const menus = fixture.debugElement
      .queryAll(By.directive(Popover))
      .map((element) => element.componentInstance as Popover);
    triggers[0].click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(menus[0].container?.querySelector('button[aria-label="Edit"]')).not.toBeNull();
    triggers[1].click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(menus[0].overlayVisible()).toBe(false);
    expect(menus[1].overlayVisible()).toBe(true);
    const disabledDelete = menus[1].container!.querySelector<HTMLButtonElement>(
      'button[aria-label="Delete"]',
    )!;
    expect(disabledDelete.disabled).toBe(true);
    disabledDelete.click();
    expect(clicked).not.toHaveBeenCalled();
    triggers[0].click();
    fixture.detectChanges();
    await fixture.whenStable();
    const buttons = (label: string) =>
      menus[0].container!.querySelectorAll<HTMLButtonElement>(`button[aria-label="${label}"]`);
    user.set({ role: 'DRIVER' });
    fixture.detectChanges();
    expect(buttons('Edit')).toHaveLength(0);
    expect(buttons('Delete')).toHaveLength(0);
    user.set({ role: 'ADMIN' });
    fixture.detectChanges();
    expect(buttons('Edit')).toHaveLength(1);
    user.set(null);
    fixture.detectChanges();
    expect(buttons('Edit')).toHaveLength(0);
  });

  it('keeps action headers, skeletons, and empty-state colspans aligned', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('columns', [{ field: 'name', label: 'Name' }]);
    fixture.componentRef.setInput('actions', [{ icon: 'pi pi-eye', onClick: vi.fn() }]);
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelectorAll('thead th')).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('tbody tr').children).toHaveLength(2);
    fixture.componentRef.setInput('loading', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('tbody td').colSpan).toBe(2);
    fixture.componentRef.setInput('actions', []);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('thead th')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('tbody td').colSpan).toBe(1);
  });

  it('renders plain headers and preserves server row order', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('columns', [{ field: 'amount', label: 'Amount', type: 'money' }]);
    fixture.componentRef.setInput('rows', [{ amount: 150 }, { amount: 50 }]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.nativeElement.querySelector('th').click();
    expect(fixture.nativeElement.querySelector('p-sorticon, p-column-filter')).toBeNull();
    expect(
      [...fixture.nativeElement.querySelectorAll('tbody tr')].map((row: HTMLElement) =>
        row.textContent?.trim(),
      ),
    ).toEqual(['$150.00', '$50.00']);
  });

  it('keeps drafts local until Apply and emits the server query', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('resource', 'expenses');
    fixture.componentRef.setInput('serverSorted', true);
    const changed = vi.fn();
    fixture.componentInstance.sortChange.subscribe(changed);
    fixture.detectChanges();
    await fixture.whenStable();
    const filters = fixture.debugElement.query(By.directive(ResourceFiltersComponent))
      .componentInstance as ResourceFiltersComponent;
    filters.open();
    const amount = filters.draft.find((f) => f.field === 'amount')!;
    amount.value = 100;
    amount.end = 200;
    fixture.detectChanges();
    await fixture.whenStable();
    const pickers = fixture.debugElement.queryAll(By.directive(DatePicker));
    expect(pickers).toHaveLength(2);
    pickers[0].injector.get(NgModel).viewToModelUpdate(new Date(2026, 9, 1));
    pickers[1].injector.get(NgModel).viewToModelUpdate(new Date(2026, 9, 31));
    fixture.detectChanges();
    await fixture.whenStable();
    const startDate = pickers[0].injector.get(NgModel).model;
    fixture.detectChanges();
    await fixture.whenStable();
    expect(pickers[0].injector.get(NgModel).model).toBe(startDate);
    expect(changed).not.toHaveBeenCalled();
    filters.commit();
    expect(changed).toHaveBeenCalledWith({
      sortBy: 'createdAt',
      sortOrder: 'desc',
      filters: JSON.stringify([
        { field: 'date', matchMode: 'gte', value: '2026-10-01' },
        { field: 'date', matchMode: 'lte', value: '2026-10-31' },
        { field: 'amount', matchMode: 'gte', value: 100 },
        { field: 'amount', matchMode: 'lte', value: 200 },
      ]),
    });
    fixture.componentRef.setInput('sort', changed.mock.calls[0][0]);
    fixture.detectChanges();
    await fixture.whenStable();
    filters.open();
    fixture.detectChanges();
    await fixture.whenStable();
    // The drawer can still be finishing its closing animation. Check the restored draft
    // rather than depending on its transient overlay DOM.
    const reopened = filters.draft.find((filter) => filter.field === 'date')!;
    expect(reopened.dateValue).toEqual(new Date(2026, 9, 1));
    filters.setDate(reopened, 'value', null);
    filters.setDate(reopened, 'end', null);
    fixture.detectChanges();
    await fixture.whenStable();
    filters.commit();
    expect(changed).toHaveBeenLastCalledWith({
      sortBy: 'createdAt',
      sortOrder: 'desc',
      filters: JSON.stringify([
        { field: 'amount', matchMode: 'gte', value: 100 },
        { field: 'amount', matchMode: 'lte', value: 200 },
      ]),
    });
    filters.clear();
    expect(changed).toHaveBeenLastCalledWith({});
  });

  it('changes visible columns without changing the resource query', async () => {
    const fixture = TestBed.createComponent(DataTable);
    fixture.componentRef.setInput('columns', [{ field: 'name', label: 'Name' }]);
    fixture.componentRef.setInput('rows', [{ name: 'Alpha', amount: 12 }]);
    const changed = vi.fn();
    fixture.componentInstance.sortChange.subscribe(changed);
    fixture.detectChanges();
    fixture.componentRef.setInput('columns', [{ field: 'amount', label: 'Amount', type: 'money' }]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('$12.00');
    expect(changed).not.toHaveBeenCalled();
  });
});
