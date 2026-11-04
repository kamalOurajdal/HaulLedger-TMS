import { LifecycleAction } from '../../domain/models/lifecycle';
import { AppRessource } from '../../core/config/domain-options';
import { LoadStatus } from '../../features/loads/loads.models';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgModel } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { DatePicker } from 'primeng/datepicker';
import { Menu } from 'primeng/menu';
import { of } from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ApiClient } from '../../data-access/http/api-client';
import { LifecycleRepository } from '../../data-access/http/lifecycle.repository';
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
        { provide: AuthStore, useValue: { company: signal(null), user: signal(null) } },
        { provide: ApiClient, useValue: { get: vi.fn(() => of({ data: [] })) } },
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
      status: LoadStatus.DRAFT,
      lifecycle: {
        delete: { allowed: true, reasons: [] },
        cancel: {
          allowed: false,
          reasons: [{ code: 'DELIVERED', message: 'Load has been delivered.' }],
        },
      },
    };
    fixture.componentRef.setInput('resource', 'loads');
    fixture.componentRef.setInput('action', 'Edit load');
    fixture.componentRef.setInput('rows', [row]);
    fixture.componentRef.setInput('columns', [{ field: 'loadNumber', label: 'Load #' }]);
    const activate = vi.fn();
    fixture.componentInstance.activate.subscribe(activate);
    fixture.detectChanges();
    await fixture.whenStable();
    const menus = fixture.debugElement.queryAll(By.directive(Menu));
    expect(menus).toHaveLength(1);
    const items = (menus[0].componentInstance as Menu).model()!;
    expect(items.map((item) => item.label)).toEqual([
      'View details',
      'Assign to trip',
      'Duplicate load',
      'Delete',
      'Edit load',
    ]);
    items.find((item) => item.label === 'Edit load')!.command?.({});
    expect(activate).toHaveBeenCalledWith(row);
    expect(items.some((item) => item.label === 'Cancel load')).toBe(false);
    items.find((item) => item.label === 'Delete')!.command?.({});
    expect(execute).not.toHaveBeenCalled();
    expect(fixture.componentInstance.lifecycleActions.selection()?.action).toBe(
      LifecycleAction.DELETE,
    );
    await fixture.componentInstance.lifecycleActions.submit({});
    expect(execute).toHaveBeenCalledWith(AppRessource.LOADS, 'load-1', LifecycleAction.DELETE, {});
  });

  it('builds separate menus for each row and preserves custom row actions', async () => {
    TestBed.overrideProvider(AuthStore, {
      useValue: { company: signal({ id: 'company-1' }), user: signal({ role: 'OWNER' }) },
    });
    const fixture = TestBed.createComponent(DataTable);
    const first = { id: 'draft-1', loadNumber: 'D-1', status: 'DRAFT' };
    const second = { id: 'paid-1', loadNumber: 'P-1', status: 'PAID' };
    const selected = vi.fn();
    fixture.componentRef.setInput('resource', 'loads');
    fixture.componentRef.setInput('rows', [first, second]);
    fixture.componentRef.setInput('columns', [{ field: 'loadNumber', label: 'Load #' }]);
    fixture.componentRef.setInput('actions', (row: typeof first) => [
      { label: 'Custom', command: () => selected(row.id) },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();
    const menus = fixture.debugElement
      .queryAll(By.directive(Menu))
      .map((node) => (node.componentInstance as Menu).model()!);
    expect(menus).toHaveLength(2);
    expect(menus[0].map((item) => item.label)).toContain('Edit load');
    expect(menus[1].map((item) => item.label)).not.toContain('Edit load');
    for (const items of menus)
      expect(items.map((item) => item.label)).toEqual(
        expect.arrayContaining(['View details', 'Duplicate load']),
      );
    expect(menus[1].some((item) => item.label === 'Cancel load' || item.label === 'Delete')).toBe(
      false,
    );
    menus[1].find((item) => item.label === 'Custom')!.command?.({});
    expect(selected).toHaveBeenCalledWith('paid-1');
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
    const reopened = fixture.debugElement.queryAll(By.directive(DatePicker));
    expect(reopened[0].injector.get(NgModel).model).toEqual(new Date(2026, 9, 1));
    reopened[0].injector.get(NgModel).viewToModelUpdate(null);
    reopened[1].injector.get(NgModel).viewToModelUpdate(null);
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
