import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import {
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import {
  map,
  of,
  skip,
  takeUntil,
  tap,
  firstValueFrom,
  Subscription,
  take,
  finalize,
  throwIfEmpty,
} from 'rxjs';

import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { money } from '../../../domain/utils/money';
import { FormField, FormFields, FormSection } from '../../../shared/forms/form-fields';
import { recordOption, recordOptionsPage, optionRecords } from '../../../shared/forms/form-schema';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { FormMode, injectFormDialogData } from '../../../shared/forms/form-dialog-data';
import { calendarDate, compact, decimalString, isoDate } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { Customer } from '../../customers/customers.models';
import { CustomersService } from '../../customers/customers.service';
import { loadView } from '../../loads/load-presentation';
import { Load } from '../../loads/loads.models';
import { LoadsService } from '../../loads/loads.service';
import { Invoice, InvoiceLineItem } from '../invoices.models';
import { InvoicesService } from '../invoices.service';

@Component({
  providers: [FormWorkflow],
  selector: 'app-invoice-editor',
  imports: [CommonModule, ReactiveFormsModule, ButtonModule, FormFields, FormShell],
  templateUrl: './invoice-editor.html',
})
export class InvoiceEditor {
  readonly actions = inject(ActionsService);
  readonly dialogData = injectFormDialogData<
    ReturnType<InvoiceEditor['form']['getRawValue']> & { loadId?: string }
  >();
  readonly recordId = this.dialogData.recordId ?? '';
  private readonly destroyRef = inject(DestroyRef);
  data = inject(InvoicesService);
  readonly editing = this.dialogData.mode === FormMode.Edit;
  readonly initializing = signal(false);
  readonly initializationError = signal('');
  private loadSubscription?: Subscription;
  readonly auth = inject(AuthStore);
  private readonly companyChanges = toObservable(this.auth.company);

  private readonly customersService = inject(CustomersService);
  readonly customersOptionRows = signal<Customer[]>([]);
  readonly readCustomers = computed<Customer[]>(() => this.customersOptionRows());
  private readonly loadsService = inject(LoadsService);
  readonly loadsOptionRows = signal<Load[]>([]);
  readonly readLoads = computed<Load[]>(() => this.loadsOptionRows());
  readLoadView(load: Load) {
    return loadView(load);
  }
  readonly customersOptionsRequest = (search: string, page: number, pageSize: number) =>
    this.customersService.list({ search, page, pageSize }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.customersOptionRows.update((rows) => optionRecords(rows, page))),
    );

  fb = inject(FormBuilder).nonNullable;
  existing: Invoice | undefined;
  form = this.fb.group({
    customerId: ['', Validators.required],
    invoiceDate: [new Date(), Validators.required],
    dueDate: [new Date(Date.now() + 30 * 86400000), Validators.required],
    adjustments: [0],
    notes: [''],
    lines: this.fb.array<ReturnType<InvoiceEditor['line']>>(
      [],
      [Validators.required, Validators.minLength(1)],
    ),
  });
  selectedLoad = new FormControl('', { nonNullable: true });
  readonly loadPickerForm = new FormGroup({ loadId: this.selectedLoad });
  readonly loadPickerFields: FormField[] = [
    {
      key: 'loadId',
      label: 'Delivered, uninvoiced load',
      type: FieldType.Select,
      loadOptions: (search, page, pageSize) => {
        const customerId = this.form.controls.customerId.value;
        if (!customerId) return of({ options: [], hasMore: false });
        return this.loadsService
          .list({
            search,
            page,
            pageSize,
            customerId,
            purpose: 'invoice-eligible',
            invoiceId: this.existing?.id,
          })
          .pipe(
            takeUntil(this.companyChanges.pipe(skip(1))),
            tap((page) => this.loadsOptionRows.update((rows) => optionRecords(rows, page))),
            map((page) => ({
              ...recordOptionsPage(page),
              options: page.data
                .filter((load) => !this.lines.value.some((line) => line.loadId === load.id))
                .map(recordOption),
            })),
          );
      },
    },
  ];
  sections: FormSection[] = [
    {
      label: 'Details',
      fields: [
        {
          key: 'customerId',
          loadOption: (value) => this.customersService.get(value).pipe(map(recordOption)),
          loadOptions: (search, page, pageSize) =>
            this.customersOptionsRequest(search, page, pageSize).pipe(map(recordOptionsPage)),
          label: 'Customer',
          type: FieldType.Select,
          required: true,
          options: this.readCustomers().map((c) => ({ value: c.id, label: c.name })),
        },
        { key: 'invoiceDate', label: 'Invoice date', type: FieldType.Date, required: true },
        { key: 'dueDate', label: 'Due date', type: FieldType.Date, required: true },
      ],
    },
    { label: 'Line Items', fields: [], extraControls: ['lines'] },
    {
      label: 'Adjustments',
      fields: [
        {
          key: 'adjustments',
          label: 'Adjustment ($)',
          type: FieldType.Number,
          hint: 'Use a negative amount for a discount or a positive amount for a fee.',
        },
        { key: 'notes', label: 'Notes', type: FieldType.Textarea },
      ],
    },
  ];
  readonly wizard = inject(FormWorkflow);
  fields: FormField[] = [
    { key: 'description', label: 'Description', required: true },
    { key: 'quantity', label: 'Quantity', type: FieldType.Number, required: true, min: 0.01 },
    { key: 'rate', label: 'Rate ($)', type: FieldType.Number, required: true, min: 0 },
  ];
  constructor() {
    this.wizard.init(this.form, this.sections);
    if (this.dialogData.mode === FormMode.Create && this.dialogData.values) {
      this.form.patchValue(this.dialogData.values, { emitEvent: false });
    }
    if (this.dialogData.mode !== FormMode.Create || this.dialogData.values?.loadId) this.load();
    this.form.controls.customerId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.form.controls.lines.clear();
        this.selectedLoad.setValue('');
        this.loadsOptionRows.set([]);
        this.loadPickerFields[0].options = [];
      });
    effect(() => {
      this.auth.company();
      this.customersOptionRows.set([]);
      this.loadsOptionRows.set([]);
    });
  }
  get lines() {
    return this.form.controls.lines;
  }
  line(l: Partial<InvoiceLineItem> = {}) {
    return this.fb.group({
      loadId: [l.loadId || ''],
      description: [l.description || 'Additional service', Validators.required],
      quantity: [Number(l.quantity ?? 1), [Validators.required, Validators.min(0.01)]],
      rate: [Number(l.rate ?? 0), [Validators.required, Validators.min(0)]],
    });
  }
  add(id = '') {
    if (id && this.lines.value.some((line) => line.loadId === id)) return;
    const l = this.readLoads().find((l) => l.id === id);
    this.lines.push(
      this.line(
        l
          ? {
              loadId: l.id,
              description: l.loadNumber + ' · ' + this.readLoadView(l).route,
              rate: l.rate,
            }
          : {},
      ),
    );
    this.form.markAsDirty();
    this.selectedLoad.setValue('');
  }
  total() {
    return money(
      this.lines.getRawValue().reduce((n, l) => n + l.quantity * l.rate, 0) +
        this.form.controls.adjustments.value,
    );
  }

  save() {
    if (this.initializing() || this.initializationError()) return;
    return this.wizard.submit(async () => {
      const v = this.form.getRawValue();
      if (v.dueDate < v.invoiceDate) throw Error('Due date must follow the invoice date.');
      if (!v.lines.length) throw Error('Add at least one line item.');
      const input = {
        customerId: v.customerId,
        invoiceDate: isoDate(v.invoiceDate)!,
        dueDate: isoDate(v.dueDate)!,
        adjustments: decimalString(v.adjustments),
        notes: v.notes,
        lines: v.lines.map((l) =>
          compact({
            loadId: l.loadId || undefined,
            description: l.description,
            quantity: decimalString(l.quantity, 3)!,
            rate: decimalString(l.rate)!,
          }),
        ),
      };
      if (this.editing && this.existing)
        await firstValueFrom(
          this.data.update(this.existing.id, input).pipe(takeUntilDestroyed(this.destroyRef)),
        );
      else await firstValueFrom(this.data.create(input).pipe(takeUntilDestroyed(this.destroyRef)));
    }, 'Invoice draft created.');
  }
  load(): void {
    if (this.dialogData.mode !== FormMode.Create && !this.recordId) {
      this.initializationError.set('Choose an invoice to edit or duplicate.');
      return;
    }
    if (this.form.dirty) return;
    this.loadSubscription?.unsubscribe();
    this.initializing.set(true);
    this.initializationError.set('');
    if (this.dialogData.mode !== FormMode.Create) {
      this.loadSubscription = this.data
        .get(this.recordId)
        .pipe(
          take(1),
          throwIfEmpty(() => new Error('The invoice was not found.')),
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.initializing.set(false)),
        )
        .subscribe({
          next: (record) => {
            if (!record) {
              this.initializationError.set('The invoice was not found.');
              return;
            }
            if (this.form.dirty) {
              this.initializationError.set(
                'The invoice could not be applied because the form has unsaved changes. Reopen it to try again.',
              );
              return;
            }
            this.existing = this.editing ? record : undefined;
            this.form.patchValue(
              {
                customerId: record.customerId,
                invoiceDate: calendarDate(record.invoiceDate) || new Date(),
                dueDate: calendarDate(record.dueDate) || new Date(),
                adjustments: Number(record.adjustments ?? 0),
                notes: record.notes ?? '',
              },
              { emitEvent: false },
            );
            this.lines.clear({ emitEvent: false });
            for (const line of record.invoiceLineItem_invoice ?? [])
              this.lines.push(this.line(line), { emitEvent: false });
            this.form.markAsPristine();
            this.form.markAsUntouched();
          },
          error: (error: unknown) =>
            this.initializationError.set(
              error instanceof Error ? error.message : 'Unable to load the invoice.',
            ),
        });
    } else {
      this.loadSubscription = this.loadsService
        .get(String(this.dialogData.values?.loadId))
        .pipe(
          take(1),
          throwIfEmpty(() => new Error('The load was not found.')),
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.initializing.set(false)),
        )
        .subscribe({
          next: (load) => {
            if (!load) {
              this.initializationError.set('The load was not found.');
              return;
            }
            if (this.form.dirty) {
              this.initializationError.set(
                'The load could not be applied because the form has unsaved changes. Reopen it to try again.',
              );
              return;
            }
            this.form.controls.customerId.setValue(load.customerId, { emitEvent: false });
            this.lines.clear({ emitEvent: false });
            this.lines.push(
              this.line({
                loadId: load.id,
                description: load.loadNumber + ' · ' + this.readLoadView(load).route,
                rate: load.rate,
              }),
            );
            this.form.markAsPristine();
            this.form.markAsUntouched();
          },
          error: (error: unknown) =>
            this.initializationError.set(
              error instanceof Error ? error.message : 'Unable to load the load.',
            ),
        });
    }
  }
}
