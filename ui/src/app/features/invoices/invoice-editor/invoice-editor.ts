import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { debounceTime, startWith } from 'rxjs';
import { money } from '../../../domain/utils/money';
import { calendarDate, compact, decimalString, isoDate } from '../../../shared/forms/input-values';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { InvoicesService } from '../invoices.service';

import { ActionsService } from '../../../core/services/actions.service';
import { FormField, FormFields, FormSection } from '../../../shared/forms/form-fields';
import { FormShell } from '../../../shared/forms/form-shell';
import { FormWorkflow } from '../../../shared/forms/form-workflow';
import { InvoiceLineItem } from '../invoices.models';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: InvoicesService }],
  selector: 'app-invoice-editor',
  imports: [CommonModule, ReactiveFormsModule, ButtonModule, SelectModule, FormFields, FormShell],
  templateUrl: './invoice-editor.html',
})
export class InvoiceEditor {
  data = inject(InvoicesService);
  a = inject(ActionsService);
  fb = inject(FormBuilder).nonNullable;
  existing = this.a.title() === 'Edit Invoice' ? (this.data.detail() ?? undefined) : undefined;
  contextLoad = this.data.loads().find((l) => l.id === this.a.context);
  form = this.fb.group({
    customerId: [
      this.existing?.customerId ||
        this.contextLoad?.customerId ||
        (this.data.customers().some((c) => c.id === this.a.context) ? this.a.context : ''),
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
        ? this.data.invoiceLines().filter((l) => l.invoiceId === this.existing!.id)
        : []
      ).map((l) => this.line(l)),
      [Validators.required, Validators.minLength(1)],
    ),
  });
  selectedLoad = new FormControl('', { nonNullable: true });
  sections: FormSection[] = [
    {
      label: 'Customer',
      fields: [
        {
          key: 'customerId',
          label: 'Customer',
          type: 'select',
          required: true,
          options: this.data.customers().map((c) => ({ value: c.id, label: c.name })),
        },
        { key: 'invoiceDate', label: 'Invoice date', type: 'date', required: true },
        { key: 'dueDate', label: 'Due date', type: 'date', required: true },
      ],
    },
    { label: 'Line Items', fields: [], controls: ['lines'] },
    {
      label: 'Adjustments',
      fields: [
        {
          key: 'adjustments',
          label: 'Adjustment ($)',
          type: 'number',
          hint: 'Use a negative amount for a discount or a positive amount for a fee.',
        },
        { key: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
  ];
  fields: FormField[] = [
    { key: 'description', label: 'Description', required: true },
    { key: 'quantity', label: 'Quantity', type: 'number', required: true, min: 0.01 },
    { key: 'rate', label: 'Rate ($)', type: 'number', required: true, min: 0 },
  ];
  wizard = new FormWorkflow(this.form, this.sections, this.a);
  eligibleIds = signal<string[]>([]);
  constructor() {
    this.form.controls.customerId.valueChanges
      .pipe(startWith(this.form.controls.customerId.value), debounceTime(350), takeUntilDestroyed())
      .subscribe((customerId) => {
        void this.loadEligible(customerId);
      });
    if (this.contextLoad && this.loads().some((l) => l.id === this.contextLoad!.id))
      this.add(this.contextLoad.id);
    this.form.controls.customerId.valueChanges.subscribe(() => this.form.controls.lines.clear());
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
  async loadEligible(customerId: string, search = '') {
    if (!customerId) {
      this.eligibleIds.set([]);
      return;
    }
    try {
      const page = await this.data.repository.options('loads', search, 'invoice-eligible', {
        customerId,
        invoiceId: this.existing?.id,
      });
      if (customerId === this.form.controls.customerId.value)
        this.eligibleIds.set(page.data.map((row) => row['id']));
    } catch (error) {
      this.wizard.error = (error as Error).message;
    }
  }
  loads() {
    return this.data.repository
      .all<import('../../loads/loads.models').Load>('loads')
      .filter(
        (l) =>
          this.eligibleIds().includes(l.id) &&
          !this.lines.value.some((line) => line.loadId === l.id),
      );
  }
  add(id = '') {
    const l = this.data.loads().find((l) => l.id === id);
    this.lines.push(
      this.line(
        l
          ? {
              loadId: l.id,
              description: l.loadNumber + ' · ' + this.data.loadView(l).route,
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
      if (this.existing) await this.data.update(this.existing.id, input);
      else await this.data.create(input);
    }, 'Invoice draft created.');
  }
}
