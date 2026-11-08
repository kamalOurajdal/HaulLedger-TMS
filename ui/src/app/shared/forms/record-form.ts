import { Directive, effect, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormRecord, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { FieldType } from '../types/form-field';
import { requestState } from '../utils/request-state';
import { ActionForm } from './action-form';
import { FormSection } from './form-fields';
import { ActionValues } from './form-values';
@Directive()
export abstract class RecordForm extends ActionForm {
  truckForm = ['Add Truck', 'Edit Truck'].includes(this.actions.title());
  trailerForm = ['Add Trailer', 'Edit Trailer'].includes(this.actions.title());
  assetForm = this.truckForm || this.trailerForm;
  file = '';
  readonly form: FormRecord<FormControl<ActionValues[string]>>;
  readonly initializing = signal(false);
  readonly initializationError = signal('');

  constructor(readonly sections: FormSection[]) {
    super();
    this.form = new FormRecord<FormControl<ActionValues[string]>>(
      Object.fromEntries(
        this.sections
          .flatMap((s) => s.fields)
          .map((f) => [
            f.key,
            new FormControl<ActionValues[string]>(
              f.type === FieldType.Number ? (this.assetForm ? null : 0) : '',
              [
                ...(f.required ? [Validators.required] : []),
                ...(f.type === FieldType.Number
                  ? [Validators.min(f.min ?? (f.required ? 0.01 : 0))]
                  : []),
                ...(f.max !== undefined ? [Validators.max(f.max)] : []),
                ...(this.assetForm && f.key === 'year' ? [Validators.pattern(/^\d{4}$/)] : []),
                ...(f.type === FieldType.Email ? [Validators.email] : []),
              ],
            ),
          ]),
      ),
    );
  }

  // Call from the child constructor, after its service and form have been initialized.
  protected loadRecord<T>(request: Observable<T>, values: (record: T) => Record<string, unknown>) {
    this.initializing.set(true);
    const state = toSignal(requestState(request));
    effect(() => {
      const result = state();
      this.initializing.set(result?.loading ?? false);
      this.initializationError.set(result?.error ?? '');
      if (result?.value) this.populateRecord(values(result.value));
    });
  }
  protected populateRecord(record: Record<string, unknown>): void {
    const values: ActionValues = {};

    for (const section of this.sections) {
      for (const field of section.fields) {
        const value = record[field.key];
        let parsedValue: ActionValues[string];

        if (field.type === FieldType.Date) {
          parsedValue = this.dateValue(value as string | null);
        } else if (field.type === FieldType.Number) {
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
  protected override canSave(): boolean {
    return !this.initializing() && !this.initializationError();
  }

  protected override get successMessage(): string {
    return this.actions.title() === 'Record Payment' ? 'Payment recorded.' : super.successMessage;
  }
}
