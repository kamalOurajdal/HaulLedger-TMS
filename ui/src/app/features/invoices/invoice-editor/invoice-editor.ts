import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { combineLatest, debounceTime, map, of, skip, switchMap, takeUntil, tap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { ActionsService } from '../../../core/services/actions.service';
import { money } from '../../../domain/utils/money';
import { ErrorState, LoadingSkeleton } from '../../../shared/components/presentation-state';
import { ActionForm } from '../../../shared/forms/action-form';
import { FormField, FormFields, FormSection } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { calendarDate, compact, decimalString, isoDate } from '../../../shared/forms/input-values';
import { FieldType } from '../../../shared/types/form-field';
import { recordLabel } from '../../../shared/utils/record-label';
import { requestState } from '../../../shared/utils/request-state';
import { Customer } from '../../customers/customers.models';
import { CustomersService } from '../../customers/customers.service';
import { loadView } from '../../loads/load-presentation';
import { Load } from '../../loads/loads.models';
import { LoadsService } from '../../loads/loads.service';
import { Invoice, InvoiceLineItem } from '../invoices.models';
import { InvoicesService } from '../invoices.service';

@Component({
  selector: 'app-invoice-editor',
  imports: [
    LoadingSkeleton,
    ErrorState,
    CommonModule,
    ReactiveFormsModule,
    ButtonModule,
    SelectModule,
    FormFields,
    FormShell,
  ],
  templateUrl: './invoice-editor.html',
})
export class InvoiceEditor extends ActionForm {
  data = inject(InvoicesService);
  readonly editRecord = this.actions.title().startsWith('Edit ')
    ? toSignal(requestState(this.data.get(this.actions.context)))
    : undefined;
  readonly initializing = computed(
    () => (this.editRecord?.()?.loading || this.contextLoadState?.()?.loading) ?? false,
  );
  readonly initializationError = computed(
    () => this.editRecord?.()?.error || this.contextLoadState?.()?.error || '',
  );
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  private readonly resetChoices = effect(() => {
    this.auth.company();
    this.customersOptionRows.set([]);
    this.loadsOptionRows.set([]);
  });
  private readonly customersService = inject(CustomersService);
  readonly customersOptionRows = signal<Customer[]>([]);
  readonly readCustomers = computed<Customer[]>(() => this.customersOptionRows());
  readonly readInvoiceLines = computed<InvoiceLineItem[]>(() =>
    this.readInvoices().flatMap((row) => row.invoiceLineItem_invoice ?? []),
  );
  readonly readInvoices = computed<Invoice[]>(() =>
    this.editRecord?.()?.value ? [this.editRecord?.()?.value as Invoice] : [],
  );
  private readonly loadsService = inject(LoadsService);
  readonly loadsOptionRows = signal<Load[]>([]);
  readonly readLoads = computed<Load[]>(() => this.eligibleState?.()?.value?.data ?? []);
  readLoadView(load: Load) {
    return loadView(load);
  }
  readonly customersOptionsRequest = (search: string) =>
    this.customersService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.customersOptionRows.set(page.data)),
    );
  readonly loadsOptionsRequest = (search: string) =>
    this.loadsService.list({ search, pageSize: 100 }).pipe(
      takeUntil(this.companyChanges.pipe(skip(1))),
      tap((page) => this.loadsOptionRows.set(page.data)),
    );

  fb = inject(FormBuilder).nonNullable;
  existing =
    this.actions.title() === 'Edit Invoice' ? (this.editRecord?.()?.value ?? undefined) : undefined;
  readonly contextLoadState = this.actions.values['loadId']
    ? toSignal(requestState(this.loadsService.get(String(this.actions.values['loadId']))))
    : undefined;
  form = this.fb.group({
    customerId: [
      this.existing?.customerId ||
        String(this.actions.values['customerId'] ?? this.actions.context ?? ''),
      Validators.required,
    ],
    invoiceDate: [calendarDate(this.existing?.invoiceDate) || new Date(), Validators.required],
    dueDate: [
      calendarDate(this.existing?.dueDate) || new Date(Date.now() + 30 * 86400000),
      Validators.required,
    ],
    adjustments: [Number(this.existing?.adjustments ?? 0)],
    notes: [this.existing?.notes || ''],
    lines: this.fb.array(
      (this.existing
        ? this.readInvoiceLines().filter((l) => l.invoiceId === this.existing!.id)
        : []
      ).map((l) => this.line(l)),
      [Validators.required, Validators.minLength(1)],
    ),
  });
  selectedLoad = new FormControl('', { nonNullable: true });
  sections: FormSection[] = [
    {
      label: 'Details',
      fields: [
        {
          key: 'customerId',
          label: 'Customer',
          type: FieldType.Select,
          required: true,
          options: this.readCustomers().map((c) => ({ value: c.id, label: c.name })),
        },
        { key: 'invoiceDate', label: 'Invoice date', type: FieldType.Date, required: true },
        { key: 'dueDate', label: 'Due date', type: FieldType.Date, required: true },
      ],
    },
    { label: 'Line Items', fields: [], controls: ['lines'] },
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
  fields: FormField[] = [
    { key: 'description', label: 'Description', required: true },
    { key: 'quantity', label: 'Quantity', type: FieldType.Number, required: true, min: 0.01 },
    { key: 'rate', label: 'Rate ($)', type: FieldType.Number, required: true, min: 0 },
  ];
  private readonly configureOptions = this.sections.forEach((section) =>
    section.fields.forEach((field) => {
      switch (field.key) {
        case 'customerId':
          field.loadOptions = (search) =>
            this.customersOptionsRequest(search).pipe(
              map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
            );
          break;
        case 'loadId':
          field.loadOptions = (search) =>
            this.loadsOptionsRequest(search).pipe(
              map((page) => page.data.map((row) => ({ value: row.id, label: recordLabel(row) }))),
            );
          break;
      }
    }),
  );
  constructor() {
    super();
    this.form.controls.customerId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.lines.clear());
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
  readonly eligibleSearch = signal('');
  private readonly customerId = toSignal(this.form.controls.customerId.valueChanges, {
    initialValue: this.form.controls.customerId.value,
  });
  readonly eligibleState = toSignal(
    combineLatest([toObservable(this.customerId), toObservable(this.eligibleSearch)]).pipe(
      debounceTime(350),
      switchMap(([customerId, search]) =>
        requestState(
          customerId
            ? this.loadsService.list({
                search,
                purpose: 'invoice-eligible',
                customerId,
                invoiceId: this.existing?.id,
                pageSize: 100,
              })
            : of({ data: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 } }),
        ),
      ),
    ),
  );
  loadEligible(search = '') {
    this.eligibleSearch.set(search);
  }
  loads() {
    return this.readLoads().filter((l) => !this.lines.value.some((line) => line.loadId === l.id));
  }
  add(id = '') {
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
  protected override get successMessage(): string {
    return 'Invoice draft created.';
  }

  protected override async saveRecord() {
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
    if (this.existing) await this.execute(this.data.update(this.existing.id, input));
    else await this.execute(this.data.create(input));
  }
  private readonly hydrateContextLoad = effect(() => {
    const load = this.contextLoadState?.()?.value;
    if (!load) return;
    this.form.controls.customerId.setValue(load.customerId);
    this.lines.push(
      this.line({
        loadId: load.id,
        description: load.loadNumber + ' · ' + this.readLoadView(load).route,
        rate: load.rate,
      }),
    );
    const customerField = this.sections[0].fields.find((field) => field.key === 'customerId');
    if (customerField && load.customer)
      customerField.options = [{ value: load.customerId, label: load.customer.name }];
  });
  private readonly hydrate = effect(() => {
    const record = this.editRecord?.()?.value;
    if (record) {
      this.existing = record;
      const customerField = this.sections
        .flatMap((section) => section.fields)
        .find((field) => field.key === 'customerId');
      if (customerField && record.customer)
        customerField.options = [{ value: record.customerId, label: record.customer.name }];
      this.form.patchValue({
        customerId: record.customerId,
        invoiceDate: calendarDate(record.invoiceDate) || new Date(),
        dueDate: calendarDate(record.dueDate) || new Date(),
        adjustments: Number(record.adjustments ?? 0),
        notes: record.notes ?? '',
      });
      this.lines.clear();
      for (const line of record.invoiceLineItem_invoice ?? []) this.lines.push(this.line(line));
      this.form.markAsPristine();
    }
  });
}
