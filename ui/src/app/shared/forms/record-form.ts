import { Directive, inject, signal } from '@angular/core';
import { FormControl, FormRecord, Validators } from '@angular/forms';
import { ActionsService } from '../../core/services/actions.service';
import { actionSections } from './action-sections';
import { FormReviewSection } from './form-shell';
import { ActionValues } from './form-values';
import { FormWorkflow } from './form-workflow';
@Directive()
export abstract class RecordForm {
  a = inject(ActionsService);
  protected abstract persist(values: ActionValues): Promise<unknown>;
  truckForm = ['Add Truck', 'Edit Truck'].includes(this.a.title());
  trailerForm = ['Add Trailer', 'Edit Trailer'].includes(this.a.title());
  assetForm = this.truckForm || this.trailerForm;
  sections = actionSections(this.a.title());
  file = '';
  form = new FormRecord<FormControl<ActionValues[string]>>(
    Object.fromEntries(
      this.sections
        .flatMap((s) => s.fields)
        .map((f) => [
          f.key,
          new FormControl<ActionValues[string]>(
            f.type === 'number' ? (this.assetForm ? null : 0) : '',
            [
              ...(f.required ? [Validators.required] : []),
              ...(f.type === 'number' ? [Validators.min(f.min ?? (f.required ? 0.01 : 0))] : []),
              ...(f.max !== undefined ? [Validators.max(f.max)] : []),
              ...(this.assetForm && f.key === 'year' ? [Validators.pattern(/^\d{4}$/)] : []),
              ...(f.type === 'email' ? [Validators.email] : []),
            ],
          ),
        ]),
    ),
  );
  wizard = new FormWorkflow(this.form, this.sections, this.a);
  constructor() {
    const today = new Date().toISOString().slice(0, 10);
    this.form.patchValue({
      paymentTermsDays: 30,
      creditLimit: 25000,
      status: this.assetForm ? 'AVAILABLE' : 'ACTIVE',
      year: this.assetForm ? null : new Date().getFullYear(),
      rate: null,
      percentage: 100,
      date: new Date(),
      start: today,
      end: today,
      invoiceId: this.a.title() === 'Record Payment' ? this.a.context : '',
      driverId: this.a.title() === 'Add Per Diem' ? this.a.context : '',
      tripId: '',
      loadId: '',
    });
  }
  readonly initializing = signal(false);
  readonly initializationError = signal('');
  protected populateRecord(record: Record<string, unknown>) {
    const values: ActionValues = {};
    for (const section of this.sections)
      for (const field of section.fields) {
        const value = record[field.key];
        values[field.key] =
          field.type === 'date'
            ? this.dateValue(value as string | null)
            : field.type === 'number'
              ? value == null
                ? null
                : Number(value)
              : ((value as ActionValues[string]) ?? '');
      }
    this.form.patchValue(values);
    this.form.markAsPristine();
  }
  private dateValue(value?: string | null): Date | null {
    if (!value) return null;
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  truckReview(): FormReviewSection[] {
    const value = (key: string): string => {
      const current = this.form.controls[key].value;
      if (current === null || current === '') return '—';
      if (current instanceof Date) {
        return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(current);
      }
      if (key === 'currentOdometer')
        return (
          new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(current)) +
          ' mi'
        );
      return this.wizard.display(key);
    };
    return [
      {
        label: 'Vehicle Information',
        step: 0,
        rows: [
          { label: 'Unit Number', value: value('unitNumber') },
          { label: 'VIN', value: value('vin') },
          { label: 'Year / Make / Model', value: ['year', 'make', 'model'].map(value).join(' / ') },
          {
            label: 'License Plate / State',
            value: ['plate', 'state'].map(value).join(' / '),
          },
          { label: 'Status', value: value('status') },
          { label: 'Current Odometer', value: value('currentOdometer') },
        ],
      },
      {
        label: 'Compliance',
        step: 1,
        rows: this.sections[1].fields.map((field) => ({
          label: field.label,
          value: value(field.key),
        })),
      },
    ];
  }

  upload(event: Event) {
    this.file = (event.target as HTMLInputElement).files?.[0]?.name || '';
    this.form.markAsDirty();
  }
  save() {
    return this.wizard.submit(
      async () => await this.persist(this.form.getRawValue() as ActionValues),
      this.a.title() === 'Record Payment' ? 'Payment recorded.' : this.a.title() + ' saved.',
    );
  }
}
