import { FieldType } from '../types/form-field';
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  DoCheck,
  effect,
  inject,
  input,
  OnDestroy,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import {
  catchError,
  debounceTime,
  map,
  Observable,
  of,
  Subject,
  Subscription,
  switchMap,
} from 'rxjs';
import { labeledOptions } from '../../core/config/domain-options';

export interface FormOption {
  label: string;
  value: string;
  detail?: string;
  disabled?: boolean;
}
export interface FormField {
  key: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  min?: number;
  max?: number;
  options?: FormOption[];
  loadOptions?: (search: string) => Observable<FormOption[]>;
  loadOption?: (value: string) => Observable<FormOption>;
  hint?: string;
}
export interface FormSection {
  label: string;
  fields: FormField[];
  controls?: string[];
}
export const options = (values: readonly (string | FormOption)[]): FormOption[] =>
  values.map((entry) => (typeof entry === 'string' ? labeledOptions([entry])[0] : entry));
@Component({
  selector: 'app-form-fields',
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    InputTextModule,
    SelectModule,
    ToggleSwitchModule,
    DatePickerModule,
    TextareaModule,
  ],
  template: ` <div
    class="form-grid grid grid-cols-2 gap-4.5 max-[480.01px]:grid-cols-[1fr] *:min-w-0 [&_.p-select]:w-full"
    [formGroup]="form()"
  >
    @for (field of fields(); track field.key) {
      <div
        class="field flex flex-col gap-1.75 min-w-0 [&.full]:col-span-full max-[480.01px]:[&.full]:col-auto [&_>_label]:justify-between [&_>_label]:text-sm [&_>_label]:text-(--text) [&_>_label]:font-[550] [&_.p-select]:w-full [&_.p-select]:min-w-0 [&_.p-inputtext]:w-full [&_.error-text]:text-xs in-[.review-fields]:mb-4 in-[.target-setting]:max-w-40 max-[480.01px]:gap-2 max-[480.01px]:[&_label]:text-sm max-[480.01px]:in-[.target-setting]:max-w-none [&_p-datepicker]:w-full [&_.p-datepicker]:w-full"
        [class.full]="field.type === FieldType.Textarea"
      >
        <label [for]="prefix() + field.key"
          >{{ field.label }}
          @if (field.required) {
            <span class="required" aria-hidden="true">*</span>
          }
        </label>
        @switch (field.type) {
          @case (FieldType.Select) {
            <p-select
              [inputId]="prefix() + field.key"
              [formControl]="control(field.key)"
              [options]="selectOptions(field)"
              (onShow)="search(field, '')"
              (onFilter)="search(field, $event.filter)"
              optionLabel="label"
              optionValue="value"
              optionDisabled="disabled"
              [filter]="true"
              filterBy="label,detail"
              [showClear]="!field.required"
              appendTo="body"
              [placeholder]="'Select ' + field.label.toLowerCase()"
              ><ng-template #item let-option
                ><div
                  class="rich-option grid gap-1 pt-0.75 pr-0 pb-0.75 pl-0 [&_small]:text-(--muted) [&_small]:whitespace-normal"
                >
                  <strong>{{ option.label }}</strong>
                  @if (option.detail) {
                    <small>{{ option.detail }}</small>
                  }
                </div></ng-template
              ></p-select
            >
          }
          @case (FieldType.Toggle) {
            <p-toggleswitch [inputId]="prefix() + field.key" [formControl]="control(field.key)" />
          }
          @case (FieldType.Textarea) {
            <textarea
              pTextarea
              [id]="prefix() + field.key"
              [formControl]="control(field.key)"
              [attr.aria-invalid]="control(field.key).invalid && control(field.key).touched"
              [attr.aria-required]="field.required || null"
              [attr.aria-describedby]="descriptionId(field)"
              rows="4"
            ></textarea>
          }
          @case (FieldType.Date) {
            <p-datepicker
              [showIcon]="true"
              [iconDisplay]="'input'"
              appendTo="body"
              [id]="prefix() + field.key"
              [formControl]="control(field.key)"
              [attr.aria-invalid]="control(field.key).invalid && control(field.key).touched"
              [attr.aria-required]="field.required || null"
              [attr.aria-describedby]="descriptionId(field)"
            />
          }
          @case (FieldType.Datetime) {
            <p-datepicker
              [showIcon]="true"
              appendTo="body"
              [iconDisplay]="'input'"
              [showTime]="true"
              [id]="prefix() + field.key"
              [formControl]="control(field.key)"
              [attr.aria-invalid]="control(field.key).invalid && control(field.key).touched"
              [attr.aria-required]="field.required || null"
              [attr.aria-describedby]="descriptionId(field)"
            />
          }
          @default {
            <input
              pInputText
              [id]="prefix() + field.key"
              [type]="field.type || FieldType.Text"
              [formControl]="control(field.key)"
              [attr.min]="field.min ?? null"
              [attr.max]="field.max ?? null"
              [attr.step]="field.type === FieldType.Number ? 'any' : null"
              [attr.aria-invalid]="control(field.key).invalid && control(field.key).touched"
              [attr.aria-describedby]="descriptionId(field)"
              [attr.aria-required]="field.required || null"
            />
          }
        }
        @if (control(field.key).invalid && control(field.key).touched) {
          <small class="error-text" [id]="prefix() + field.key + '-hint'">{{
            errorMessage(field)
          }}</small>
        } @else if (field.hint) {
          <small class="muted" [id]="prefix() + field.key + '-hint'">{{ field.hint }}</small>
        }
      </div>
    }
  </div>`,
})
export class FormFields implements DoCheck, OnDestroy {
  readonly FieldType = FieldType;
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly searches = new Map<string, Subject<string>>();
  private readonly selections = new Map<
    string,
    { control: FormControl; value: unknown; subscription?: Subscription }
  >();
  readonly remoteOptions = signal<Record<string, FormOption[]>>({});

  form = input.required<FormGroup>();
  fields = input.required<FormField[]>();
  prefix = input('form-');

  constructor() {
    effect((onCleanup) => {
      const form = this.form();
      this.fields();
      untracked(() => this.resolveSelections());
      const subscription = form.valueChanges.subscribe(() => {
        untracked(() => this.resolveSelections());
        this.changeDetector.markForCheck();
      });
      onCleanup(() => subscription.unsubscribe());
    });
  }

  selectOptions(field: FormField) {
    const remote = this.remoteOptions()[field.key];
    if (!remote) return field.options ?? [];
    const options = new Map(remote.map((option) => [option.value, option]));
    const selected = this.control(field.key).value;
    for (const option of field.options ?? []) {
      if (option.value === selected) options.set(option.value, option);
    }
    return [...options.values()];
  }

  ngDoCheck() {
    this.resolveSelections();
  }

  private resolveSelections() {
    // Also covers values patched with emitEvent: false and fields shown on later wizard steps.
    const fields = this.fields();
    for (const [key, selection] of this.selections) {
      if (!fields.some((field) => field.key === key)) {
        selection.subscription?.unsubscribe();
        this.selections.delete(key);
      }
    }
    for (const field of fields) {
      if (!field.loadOptions) continue;
      const control = this.control(field.key);
      const value = control.value;
      const previous = this.selections.get(field.key);
      if (previous?.control === control && previous.value === value) continue;
      previous?.subscription?.unsubscribe();
      const selection = { control, value, subscription: undefined as Subscription | undefined };
      this.selections.set(field.key, selection);
      if (!value || this.selectOptions(field).some((option) => option.value === value)) continue;
      const request = field.loadOption
        ? field.loadOption(String(value)).pipe(map((option) => [option]))
        : field.loadOptions('');
      selection.subscription = request
        .pipe(
          catchError(() => of([])),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((options) => {
          if (control.value !== value) return;
          const option = options.find((option) => option.value === value);
          if (!option) return;
          const currentField = this.fields().find((current) => current.key === field.key);
          if (!currentField) return;
          currentField.options = [
            ...(currentField.options ?? []).filter((current) => current.value !== value),
            option,
          ];
          this.remoteOptions.update((current) => ({
            ...current,
            [field.key]: [
              ...(current[field.key] ?? []).filter((current) => current.value !== value),
              option,
            ],
          }));
        });
    }
  }

  search(field: FormField, query: string) {
    if (!field.loadOptions) return;
    let stream = this.searches.get(field.key);
    if (!stream) {
      stream = new Subject<string>();
      stream
        .pipe(
          debounceTime(350),
          switchMap((search) =>
            (this.fields().find((current) => current.key === field.key)?.loadOptions ??
              field.loadOptions)!(search).pipe(catchError(() => of(field.options ?? []))),
          ),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((options) => {
          const currentField = this.fields().find((current) => current.key === field.key) ?? field;
          const control = this.form().get(field.key);
          if (!control) return;
          const selected = control.value;
          const retained = this.selectOptions(currentField).filter(
            (option) =>
              option.value === selected && !options.some((next) => next.value === selected),
          );
          currentField.options = [...retained, ...options];
          this.remoteOptions.update((current) => ({
            ...current,
            [field.key]: currentField.options!,
          }));
        });
      this.searches.set(field.key, stream);
    }
    stream.next(query);
  }
  ngOnDestroy() {
    this.selections.forEach((selection) => selection.subscription?.unsubscribe());
    this.searches.forEach((stream) => stream.complete());
  }

  descriptionId(field: FormField) {
    const control = this.control(field.key);
    return field.hint || (control.invalid && control.touched)
      ? this.prefix() + field.key + '-hint'
      : null;
  }

  errorMessage(field: FormField) {
    const errors = this.control(field.key).errors;
    if (errors?.['required']) return `${field.label} is required.`;
    if (errors?.['email']) return 'Enter an email address, such as name@company.com.';
    if (errors?.['min']) return `Enter ${errors['min'].min} or more.`;
    if (errors?.['max']) return `Enter ${errors['max'].max} or less.`;
    return `Enter a valid ${field.label.toLowerCase()}.`;
  }

  control(key: string): FormControl {
    return this.form().get(key) as FormControl;
  }
}
