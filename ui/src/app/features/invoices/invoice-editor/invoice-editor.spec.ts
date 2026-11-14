import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, Subject } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { provideFormDialog } from '../../../testing/form-dialog';
import { CustomersService } from '../../customers/customers.service';
import { LoadsService } from '../../loads/loads.service';
import { InvoicesService } from '../invoices.service';
import { InvoiceEditor } from './invoice-editor';

it('adds loads from any loaded page and resets the picker when the customer changes', async () => {
  const list = vi.fn(({ page, pageSize }) =>
    of({
      data: [{ id: `load-${page}`, loadNumber: `L${page}`, rate: String(page * 100) }],
      meta: { page, pageSize, total: 21, totalPages: 2 },
    }),
  );
  TestBed.configureTestingModule({
    providers: [
      ...provideFormDialog(false),
      {
        provide: ActionsService,
        useValue: {
          title: signal('Create Invoice'),
          values: {},
          context: '',
          saved: new Subject<void>(),
        },
      },
      { provide: AuthStore, useValue: { company: signal({ id: 'company' }) } },
      { provide: CustomersService, useValue: {} },
      { provide: LoadsService, useValue: { list } },
      { provide: InvoicesService, useValue: {} },
    ],
  });
  TestBed.overrideComponent(InvoiceEditor, { set: { template: '', imports: [] } });
  const fixture = TestBed.createComponent(InvoiceEditor);
  fixture.detectChanges();
  const editor = fixture.componentInstance;
  editor.form.controls.customerId.setValue('customer-1');
  const loadOptions = editor.loadPickerFields[0].loadOptions!;
  const first = await firstValueFrom(loadOptions('', 1, 20));
  const second = await firstValueFrom(loadOptions('', 2, 20));
  expect(first.hasMore).toBe(true);
  expect(second.hasMore).toBe(false);
  expect(list).toHaveBeenLastCalledWith(
    expect.objectContaining({
      customerId: 'customer-1',
      purpose: 'invoice-eligible',
      page: 2,
      pageSize: 20,
    }),
  );

  editor.add('load-1');
  editor.add('load-2');
  editor.add('load-2');
  expect(editor.lines.getRawValue().map(({ loadId, rate }) => ({ loadId, rate }))).toEqual([
    { loadId: 'load-1', rate: 100 },
    { loadId: 'load-2', rate: 200 },
  ]);
  expect((await firstValueFrom(loadOptions('', 1, 20))).options).toEqual([]);
  editor.form.controls.customerId.setValue('customer-2');
  expect(editor.lines.length).toBe(0);
  expect(editor.selectedLoad.value).toBe('');
  expect(editor.readLoads()).toEqual([]);
});
