import { Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DrawerModule } from 'primeng/drawer';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { ResourceEntitySelect } from './resource-entity-select';
import {
  AppliedFilter,
  FilterDefinition,
  FilterOperator,
  FilterOption,
  FilterValue,
  RESOURCE_FILTERS,
  ResourceFilterValue,
  ResourceName,
} from './resource-filter-registry';
import { validFilter } from './resource-filter-state';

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
  resource = input.required<ResourceName>();
  value = input.required<ResourceFilterValue>();
  sortOnly = input(false);
  sortOptions = input<readonly FilterOption[]>();
  apply = output<ResourceFilterValue>();
  reset = output<void>();
  readonly config = computed(() => RESOURCE_FILTERS[this.resource()]);
  readonly sorts = computed(() => [...(this.sortOptions() ?? this.config().sorts)]);
  readonly active = computed(() => this.value().filters);
  visible = false;
  draft: AppliedFilter[] = [];
  sortBy = 'createdAt';
  sortOrder: 'asc' | 'desc' = 'desc';
  error = '';
  readonly directions = [
    { label: 'Ascending · Lowest / A–Z / Oldest first', value: 'asc' },
    { label: 'Descending · Highest / Z–A / Newest first', value: 'desc' },
  ];
  readonly operatorLabels: Record<FilterOperator, string> = {
    contains: 'Contains',
    equals: 'Equals',
    gt: 'Greater than / After',
    lt: 'Less than / Before',
    between: 'Between',
    in: 'Any of',
  };
  open() {
    this.draft = this.config().filters.map((def) => {
      const applied = this.value().filters.find((f) => f.field === def.key);
      return applied
        ? { ...applied, value: Array.isArray(applied.value) ? [...applied.value] : applied.value }
        : { field: def.key, operator: def.operators[0], value: null };
    });
    this.sortBy = this.value().sortBy;
    this.sortOrder = this.value().sortOrder;
    this.error = '';
    this.visible = true;
  }
  operators(def: FilterDefinition) {
    return def.operators.map((value) => ({ value, label: this.operatorLabels[value] }));
  }
  date(value: FilterValue | undefined): Date | null {
    return typeof value === 'string' ? new Date(`${value}T00:00:00`) : null;
  }
  day(value: Date | null): string | null {
    return value
      ? `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
      : null;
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
      filters: filters.map((f) => ({ ...f, end: f.operator === 'between' ? f.end : undefined })),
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
