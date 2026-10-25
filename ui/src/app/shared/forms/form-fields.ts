import { WorkspaceRepository } from '../../data-access/http/workspace.repository';
import { ActionsService } from '../../core/services/actions.service';
import type { ApiRecord } from '../../data-access/http/dto-mappers';
import { Component, input, inject, OnDestroy } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { labeledOptions } from '../../core/config/domain-options';
import { DatePickerModule } from 'primeng/datepicker';
export interface FormOption {
  label: string;
  value: string;
  detail?: string;
  disabled?: boolean;
}
export interface FormField {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'email' | 'date' | 'datetime' | 'textarea' | 'select' | 'toggle';
  required?: boolean;
  min?: number;
  max?: number;
  options?: FormOption[];
  hint?: string;
}
export interface FormSection {
  label: string;
  fields: FormField[];
  controls?: string[];
}
export const options = (values: string[]): FormOption[] => labeledOptions(values);
@Component({
  selector: 'app-form-fields',
  imports: [CommonModule, ReactiveFormsModule, InputTextModule, SelectModule, ToggleSwitchModule, DatePickerModule],
  template: ` <div
    class="form-grid grid grid-cols-2 gap-4.5 max-[480.01px]:grid-cols-[1fr] *:min-w-0 [&_.p-select]:w-full"
    [formGroup]="form()"
  >
    @for (field of fields(); track field.key) {
      <div
        class="field flex flex-col gap-1.75 min-w-0 [&.full]:col-span-full max-[480.01px]:[&.full]:col-auto [&_>_label]:justify-between [&_>_label]:text-sm [&_>_label]:text-(--text) [&_>_label]:font-[550] [&_.p-select]:w-full [&_.p-select]:min-w-0 [&_.p-inputtext]:w-full [&_textarea]:[border-width:1px] [&_textarea]:border-solid [&_textarea]:border-(--border) [&_textarea]:rounded-md [&_textarea]:p-2.5 [&_textarea]:bg-(--surface) [&_textarea]:text-(--text) [&_textarea]:resize-y [&_.error-text]:text-xs in-[.review-fields]:mb-4 in-[.target-setting]:max-w-40 max-[480.01px]:gap-2 max-[480.01px]:[&_label]:text-sm max-[480.01px]:in-[.target-setting]:max-w-none [&_p-datepicker]:w-full [&_.p-datepicker]:w-full"
        [class.full]="field.type === 'textarea'"
      >
        <label [for]="prefix() + field.key"
          >{{ field.label }}
          @if (field.required) {
            <span class="required" aria-hidden="true">*</span>
          }
        </label>
        @switch (field.type) {
          @case ('select') {
            <p-select
              [inputId]="prefix() + field.key"
              [formControl]="control(field.key)"
              [options]="selectOptions(field)"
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
          @case ('toggle') {
            <p-toggleswitch [inputId]="prefix() + field.key" [formControl]="control(field.key)" />
          }
          @case ('textarea') {
            <textarea
              [id]="prefix() + field.key"
              [formControl]="control(field.key)"
              [attr.aria-invalid]="control(field.key).invalid && control(field.key).touched"
              [attr.aria-required]="field.required || null"
              [attr.aria-describedby]="descriptionId(field)"
              rows="4"
            ></textarea>
          }
          @case ('date') {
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
          @case ('datetime') {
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
              [type]="field.type || 'text'"
              [formControl]="control(field.key)"
              [attr.min]="field.min ?? null"
              [attr.max]="field.max ?? null"
              [attr.step]="field.type === 'number' ? 'any' : null"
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
export class FormFields implements OnDestroy {
  private repository = inject(WorkspaceRepository);
  private actions = inject(ActionsService);
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private resources: Record<string, string> = {
    customerId: 'customers',
    vendorId: 'vendors',
    truckId: 'trucks',
    trailerId: 'trailers',
    driverId: 'drivers',
    paidByDriverId: 'drivers',
    tripId: 'trips',
    loadId: 'loads',
    invoiceId: 'invoices',
    categoryId: 'expense-categories',
    parentId: 'expense-categories',
  };
  private purpose() {
    return ['New Trip', 'Dispatch Load', 'Assign Existing Load'].includes(this.actions.title())
      ? 'available'
      : '';
  }
  selectOptions(field: FormField) {
    const resource = this.resources[field.key];
    if (!resource) return field.options ?? [];
    const rows = this.repository.selectors()[resource + ':' + this.purpose()];
    if (!rows) return field.options ?? [];
    const selected = this.control(field.key).value;
    const candidates =
      field.key === 'categoryId' ? rows.filter((r) => !r['parentId'] && r['isActive']) : rows;
    const options = candidates.map((r) => ({
      value: r['id'] as string,
      label: (r['name'] ??
        r['fullName'] ??
        r['unitNumber'] ??
        r['loadNumber'] ??
        r['tripNumber'] ??
        r['invoiceNumber'] ??
        r['id']) as string,
    }));
    const current = field.options?.find((o) => o.value === selected);
    if (current && !options.some((o) => o.value === selected)) options.unshift(current);
    return options;
  }
  search(field: FormField, query: string) {
    const resource = this.resources[field.key];
    if (!resource) return;
    clearTimeout(this.timers.get(field.key));
    this.timers.set(
      field.key,
      setTimeout(() => {
        void this.repository
          .options(
            resource,
            query,
            this.purpose(),
            field.key === 'loadId' && this.form().get('tripId')?.value
              ? { tripId: this.form().get('tripId')?.value }
              : {},
          )
          .catch((e) => this.actions.notify(e.message, 'Could not load options', 'error'));
      }, 350),
    );
  }
  ngOnDestroy() {
    this.timers.forEach((timer) => clearTimeout(timer));
  }

  form = input.required<FormGroup>();
  fields = input.required<FormField[]>();
  prefix = input('form-');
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
