import { Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DrawerModule } from 'primeng/drawer';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../../core/config/domain-options';
import { ResourceEntitySelect } from './resource-entity-select';
import {
  AppliedFilter,
  FilterOperator,
  FilterOption,
  FilterValue,
  RESOURCE_FILTERS,
  ResourceFilterValue,
} from './resource-filter-registry';
import { validFilter } from './resource-filter-state';

interface DraftFilter extends AppliedFilter {
  dateValue: Date | null;
  dateEnd: Date | null;
}

@Component({
  selector: 'app-resource-filters',
  imports: [
    FormsModule,
    ButtonModule,
    DatePickerModule,
    DrawerModule,
    InputNumberModule,
    InputTextModule,
    MultiSelectModule,
    SelectModule,
    ResourceEntitySelect,
  ],
  templateUrl: './resource-filters.html',
  host: { class: 'block min-w-0' },
})
export class ResourceFiltersComponent {
  resource = input.required<AppRessource>();
  value = input.required<ResourceFilterValue>();
  sortOnly = input(false);
  excludedFields = input<readonly string[]>([]);
  sortOptions = input<readonly FilterOption[]>();
  apply = output<ResourceFilterValue>();
  reset = output<void>();

  visible = false;
  draft: DraftFilter[] = [];
  sortBy = 'createdAt';
  sortOrder: 'asc' | 'desc' = 'desc';
  error = '';

  readonly config = computed(() => ({
    ...RESOURCE_FILTERS[this.resource()],
    filters: RESOURCE_FILTERS[this.resource()].filters.filter(
      (def) => !this.excludedFields().includes(def.key),
    ),
  }));
  readonly sorts = computed(() => [...(this.sortOptions() ?? this.config().sorts)]);
  readonly active = computed(() =>
    this.value().filters.filter((f) => !this.excludedFields().includes(f.field)),
  );
  readonly directions = [
    { label: 'Ascending', value: 'asc' },
    { label: 'Descending', value: 'desc' },
  ];
  readonly operatorLabels: Record<FilterOperator, string> = {
    contains: 'Contains',
    equals: 'Equals',
    gt: 'Greater than / After',
    lt: 'Less than / Before',
    between: 'Between',
    in: 'Any of',
  };
  readonly fields = computed(() =>
    this.config().filters.map((def) => ({
      ...def,
      operatorOptions: def.operators.map((value) => ({
        value,
        label: this.operatorLabels[value],
      })),
    })),
  );
  open() {
    this.draft = this.config().filters.map((def) => {
      const applied = this.value().filters.find((f) => f.field === def.key);
      const filter: AppliedFilter = applied
        ? { ...applied, value: Array.isArray(applied.value) ? [...applied.value] : applied.value }
        : { field: def.key, operator: def.operators[0], value: null };
      return {
        ...filter,
        dateValue: def.type === 'date' ? this.date(filter.value) : null,
        dateEnd: def.type === 'date' ? this.date(filter.end) : null,
      };
    });
    this.sortBy = this.value().sortBy;
    this.sortOrder = this.value().sortOrder;
    this.error = '';
    this.visible = true;
  }
  private date(value: FilterValue | undefined): Date | null {
    return typeof value === 'string' ? new Date(`${value}T00:00:00`) : null;
  }
  private day(value: Date | null): string | null {
    return value
      ? `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
      : null;
  }
  setDate(filter: DraftFilter, bound: 'value' | 'end', date: Date | null) {
    // Keep the DatePicker model reference stable between user edits. Creating a
    // Date in a template binding makes NgModel schedule another check forever.
    if (bound === 'value') filter.dateValue = date;
    else filter.dateEnd = date;
    filter[bound] = this.day(date);
  }
  text(value: FilterValue) {
    return typeof value === 'string' ? value : null;
  }
  commit() {
    const filters = this.sortOnly()
      ? []
      : this.draft.filter(
          (f) =>
            (f.value !== null &&
              f.value !== '' &&
              (!Array.isArray(f.value) || f.value.length > 0)) ||
            (f.operator === 'between' && f.end != null && f.end !== ''),
        );
    if (
      filters.some(
        (f) =>
          !validFilter(
            this.config().filters.find((d) => d.key === f.field)!,
            f,
          ),
      )
    ) {
      this.error = 'Enter valid values. The start of a range must not exceed its end.';
      return;
    }
    this.apply.emit({
      filters: filters.map((f) => ({
        field: f.field,
        operator: f.operator,
        value: f.value,
        end: f.operator === 'between' ? f.end : undefined,
      })),
      sortBy: this.sortBy,
      sortOrder: this.sortOrder,
    });
    this.visible = false;
  }
  clearAll() {
    this.apply.emit({ ...this.value(), filters: [] });
  }
  clear() {
    this.reset.emit();
    this.visible = false;
  }
  remove(field: string) {
    this.apply.emit({
      ...this.value(),
      filters: this.value().filters.filter((f) => f.field !== field),
    });
  }
  chip(filter: AppliedFilter) {
    const def = this.config().filters.find((d) => d.key === filter.field);
    const label = (value: FilterValue | undefined) =>
      def?.options?.find((o) => o.value === value)?.label ?? String(value ?? 'Any');
    const value = Array.isArray(filter.value)
      ? filter.value.map(label).join(', ')
      : label(filter.value);
    return `${def?.label ?? filter.field}: ${filter.operator === 'between' ? `${value} – ${label(filter.end)}` : `${filter.operator === 'gt' ? '> ' : filter.operator === 'lt' ? '< ' : ''}${value}`}`;
  }
}
