import { Directive, inject, signal } from '@angular/core';
import { FormControl, FormRecord, Validators } from '@angular/forms';
import { ActionsService } from '../../core/services/actions.service';
import { actionSections } from './action-sections';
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
  readonly initializing = signal(false);
  readonly initializationError = signal('');
  protected populateRecord(record: Record<string, unknown>): void {
    const values: ActionValues = {};
  
    for (const section of this.sections) {
      for (const field of section.fields) {
        const value = record[field.key];
        let parsedValue: ActionValues[string];
  
        if (field.type === 'date') {
          parsedValue = this.dateValue(value as string | null);
        } else if (field.type === 'number') {
          parsedValue = value == null ? null : Number(value);
        } else {
          parsedValue = (value as ActionValues[string]) ?? '';
        }
  
        values[field.key] = parsedValue;
      }
    }
  
    this.form.patchValue(values);
    this.form.markAsPristine();
  }
  private dateValue(value?: string | null): Date | null {
    if (!value) return null;
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  upload(event: Event) {
    this.file = (event.target as HTMLInputElement).files?.[0]?.name || '';
    this.form.markAsDirty();
  }
  save() {
    return this.wizard.submit(
      () => this.persist(this.form.getRawValue()),
      this.a.title() === 'Record Payment' ? 'Payment recorded.' : this.a.title() + ' saved.',
    );
  }
}
