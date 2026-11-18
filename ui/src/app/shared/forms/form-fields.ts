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
import { MessageService } from 'primeng/api';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { Select, SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import {
  catchError,
  defer,
  EMPTY,
  finalize,
  map,
  Observable,
  of,
  Subject,
  Subscription,
  switchMap,
  timer,
} from 'rxjs';
import { labeledOptions } from '../../core/config/domain-options';
import { FieldType } from '../types/form-field';

export interface FormOption {
  label: string;
  value: string;
  detail?: string;
  disabled?: boolean;
}
export interface FormOptionPage {
  options: FormOption[];
  hasMore: boolean;
}

export interface FormField {
  key: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  min?: number;
  max?: number;
  options?: FormOption[];
  loadOptions?: (search: string, page: number, pageSize: number) => Observable<FormOptionPage>;
  loadOption?: (value: string) => Observable<FormOption>;
  hint?: string;
}
export interface FormSection {
  label: string;
  fields: FormField[];
  extraControls?: string[];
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
    InputNumberModule,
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
              #remoteSelect
              [inputId]="prefix() + field.key"
              [formControl]="control(field.key)"
              [options]="selectOptions(field)"
              [attr.aria-busy]="isLoading(field)"
              (onShow)="openOptions(field, remoteSelect)"
              (onHide)="closeOptions(field)"
              [resetFilterOnHide]="true"
              (onFilter)="search(field, $event.filter)"
              optionLabel="label"
              optionValue="value"
              optionDisabled="disabled"
              [filter]="true"
              filterBy="label,detail"
              [showClear]="!field.required"
              appendTo="body"
              [placeholder]="
                isLoading(field) ? loadingLabel(field) : 'Select ' + field.label.toLowerCase()
              "
              ><ng-template #item let-option
                ><div
                  class="rich-option grid gap-1 pt-0.75 pr-0 pb-0.75 pl-0 [&_small]:text-(--muted) [&_small]:whitespace-normal"
                >
                  <strong>{{ option.label }}</strong>
                  @if (option.detail) {
                    <small>{{ option.detail }}</small>
                  }
                </div></ng-template
              >
              <ng-template #dropdownicon>
                <i
                  [class]="isLoading(field) ? 'pi pi-spinner pi-spin' : 'pi pi-chevron-down'"
                  aria-hidden="true"
                ></i>
              </ng-template>
              <ng-template #empty>
                @if (!isLoading(field) && !searchErrors()[field.key]) {
                  {{ searchQueries()[field.key] ? 'No matches found.' : 'No options available.' }}
                }
              </ng-template>
              <ng-template #emptyfilter>
                @if (!isLoading(field) && !searchErrors()[field.key]) {
                  No matches found.
                }
              </ng-template>
              <ng-template #footer>
                @if (isLoading(field)) {
                  <div
                    class="flex items-center gap-2 px-3 py-3 text-sm text-(--muted)"
                    role="status"
                  >
                    <i class="pi pi-spinner pi-spin" aria-hidden="true"></i>
                    {{ loadingLabel(field) }}
                  </div>
                } @else if (searchErrors()[field.key]) {
                  <div
                    class="flex items-center justify-between gap-3 px-3 py-3 text-sm"
                    role="status"
                  >
                    <span>{{ searchErrors()[field.key] }}</span>
                    <button type="button" class="shrink-0 underline" (click)="retryOptions(field)">
                      Retry
                    </button>
                  </div>
                } @else if (pages()[field.key]?.hasMore) {
                  <button
                    type="button"
                    class="w-full px-3 py-3 text-sm underline"
                    (click)="loadMore(field)"
                  >
                    Load more
                  </button>
                }
              </ng-template>
            </p-select>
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
          @case (FieldType.Number) {
            <p-inputnumber
              [inputId]="prefix() + field.key"
              [formControl]="control(field.key)"
              [min]="field.min ?? null"
              [max]="field.max ?? null"
              mode="decimal"
              [minFractionDigits]="0"
              [maxFractionDigits]="10"
              [useGrouping]="true"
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
              /* [attr.step]="field.type === FieldType.Number ? 'any' : null" */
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
  private readonly messages = inject(MessageService);

  private notifyOptionError(field: FormField, error: unknown) {
    this.messages.add({
      severity: 'error',
      summary: `Could not load ${field.label}`,
      detail: error instanceof Error ? error.message : 'Unable to load options. Please try again.',
      life: 4000,
    });
  }

  readonly FieldType = FieldType;
  private readonly optionPageSize = 20;
  readonly pages = signal<Record<string, { page: number; hasMore: boolean }>>({});
  private readonly requestedPages = signal<Record<string, number>>({});
  private readonly scrollListeners = new Map<string, () => void>();
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly searches = new Map<
    string,
    { queries: Subject<{ query: string; page: number }>; subscription: Subscription }
  >();
  private readonly searchLoading = signal<Record<string, boolean>>({});
  private readonly selectionLoading = signal<Record<string, boolean>>({});
  readonly searchQueries = signal<Record<string, string>>({});
  readonly searchErrors = signal<Record<string, string>>({});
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

  isLoading(field: FormField): boolean {
    return !!(this.searchLoading()[field.key] || this.selectionLoading()[field.key]);
  }

  loadingLabel(field: FormField): string {
    if (this.searchLoading()[field.key]) {
      if (this.requestedPages()[field.key] > 1) return 'Loading more…';
      return this.searchQueries()[field.key] ? 'Searching…' : 'Loading options…';
    }
    return 'Loading selection…';
  }

  ngDoCheck() {
    this.resolveSelections();
  }

  private resolveSelections() {
    // Also covers values patched with emitEvent: false and fields shown on later wizard steps.
    const fields = this.fields();
    for (const [key, search] of this.searches) {
      if (!fields.some((field) => field.key === key)) {
        search.subscription.unsubscribe();
        search.queries.complete();
        this.searches.delete(key);
        this.scrollListeners.get(key)?.();
        this.scrollListeners.delete(key);
      }
    }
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
      this.selectionLoading.update((current) => ({ ...current, [field.key]: true }));
      selection.subscription = defer(() =>
        field.loadOption
          ? field.loadOption(String(value)).pipe(map((option) => [option]))
          : field.loadOptions!('', 1, this.optionPageSize).pipe(map((page) => page.options)),
      )
        .pipe(
          catchError((error) => {
            this.notifyOptionError(field, error);
            return of([]);
          }),
          finalize(() =>
            this.selectionLoading.update((current) => ({ ...current, [field.key]: false })),
          ),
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

  openOptions(field: FormField, select: Select) {
    if (!field.loadOptions) return;
    this.closeOptions(field);
    const list = select.itemsViewChild()?.nativeElement as HTMLElement | undefined;
    const container = list?.closest<HTMLElement>('.p-select-list-container');
    if (container) {
      const onScroll = () => {
        if (container.scrollHeight - container.scrollTop - container.clientHeight <= 64) {
          this.loadMore(field);
        }
      };
      container.addEventListener('scroll', onScroll, { passive: true });
      this.scrollListeners.set(field.key, () => container.removeEventListener('scroll', onScroll));
    }
    this.search(field, '');
  }

  closeOptions(field: FormField) {
    this.scrollListeners.get(field.key)?.();
    this.scrollListeners.delete(field.key);
  }

  search(field: FormField, query: string) {
    if (!field.loadOptions) return;
    this.pages.update((current) => ({ ...current, [field.key]: { page: 0, hasMore: false } }));
    this.requestOptions(field, query, 1);
  }

  loadMore(field: FormField) {
    const page = this.pages()[field.key];
    if (!page?.hasMore || this.searchLoading()[field.key] || this.searchErrors()[field.key]) return;
    this.requestOptions(field, this.searchQueries()[field.key] ?? '', page.page + 1);
  }

  retryOptions(field: FormField) {
    if (this.searchLoading()[field.key]) return;
    this.requestOptions(
      field,
      this.searchQueries()[field.key] ?? '',
      this.requestedPages()[field.key] ?? 1,
    );
  }

  private requestOptions(field: FormField, query: string, page: number) {
    if (!field.loadOptions) return;
    let search = this.searches.get(field.key);
    if (!search) {
      const queries = new Subject<{ query: string; page: number }>();
      const subscription = queries
        .pipe(
          // Cancel the previous request as soon as the query changes, including during debounce.
          switchMap(({ query, page }) => {
            this.requestedPages.update((current) => ({ ...current, [field.key]: page }));
            this.searchQueries.update((current) => ({ ...current, [field.key]: query }));
            this.searchErrors.update((current) => ({ ...current, [field.key]: '' }));
            this.searchLoading.update((current) => ({ ...current, [field.key]: true }));
            return timer(query && page === 1 ? 350 : 0).pipe(
              switchMap(() => {
                const currentField =
                  this.fields().find((current) => current.key === field.key) ?? field;
                return defer(() => currentField.loadOptions!(query, page, this.optionPageSize));
              }),
              catchError((error) => {
                this.notifyOptionError(field, error);
                this.searchErrors.update((current) => ({
                  ...current,
                  [field.key]: 'Could not load options.',
                }));
                return EMPTY;
              }),
              finalize(() =>
                this.searchLoading.update((current) => ({ ...current, [field.key]: false })),
              ),
            );
          }),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((result) => {
          const page = this.requestedPages()[field.key];
          const options = result.options;
          const currentField = this.fields().find((current) => current.key === field.key) ?? field;
          const control = this.form().get(field.key);
          if (!control) return;
          const selected = control.value;
          const retained = this.selectOptions(currentField).filter(
            (option) => page > 1 || option.value === selected,
          );
          currentField.options = [
            ...new Map([...retained, ...options].map((option) => [option.value, option])).values(),
          ];
          this.pages.update((current) => ({
            ...current,
            [field.key]: { page, hasMore: result.hasMore },
          }));
          this.remoteOptions.update((current) => ({
            ...current,
            [field.key]: currentField.options!,
          }));
        });
      search = { queries, subscription };
      this.searches.set(field.key, search);
    }
    search.queries.next({ query, page });
  }
  ngOnDestroy() {
    this.scrollListeners.forEach((cleanup) => cleanup());
    this.selections.forEach((selection) => selection.subscription?.unsubscribe());
    this.searches.forEach(({ queries, subscription }) => {
      subscription.unsubscribe();
      queries.complete();
    });
  }

  descriptionId(field: FormField) {
    const control = this.control(field.key);
    return field.hint || (control.invalid && control.touched)
      ? this.prefix() + field.key + '-hint'
      : null;
  }

  errorMessage(field: FormField) {
    const errors = this.control(field.key).errors;
    if (errors?.['message']) return String(errors['message']);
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
