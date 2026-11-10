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
  readonly form: FormRecord<FormControl<ActionValues[string]>>;
  readonly initializing = signal(false);
  readonly initializationError = signal('');

  readonly editing = !!this.actions.context;

  get saveLabel(): string {
    return 'Save';
  }

  constructor(readonly sections: FormSection[]) {
    super();
    this.form = new FormRecord<FormControl<ActionValues[string]>>(
      Object.fromEntries(
        this.sections
          .flatMap((s) => s.fields)
          .map((f) => [
            f.key,
            new FormControl<ActionValues[string]>(
              f.type === FieldType.Number ? 0 : '',
              [
                ...(f.required ? [Validators.required] : []),
                ...(f.type === FieldType.Number
                  ? [Validators.min(f.min ?? (f.required ? 0.01 : 0))]
                  : []),
                ...(f.max !== undefined ? [Validators.max(f.max)] : []),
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
        } else if (field.type === FieldType.Datetime) {
          const date = value
            ? value instanceof Date
              ? value
              : new Date(String(value))
            : null;

          parsedValue =
            date && !Number.isNaN(date.getTime())
              ? date
              : null;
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
    this.form.markAsUntouched();
  }

  private dateValue(value?: string | null): Date | null {
    if (!value) return null;
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  protected override canSave(): boolean {
    return !this.initializing() && !this.initializationError();
  }
}
