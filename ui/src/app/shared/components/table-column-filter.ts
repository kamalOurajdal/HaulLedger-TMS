import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { MultiSelectModule } from 'primeng/multiselect';
import { TableColumnFilterModel } from './table-filtering';
import { SelectModule } from 'primeng/select';

@Component({
  selector: 'app-table-column-filter',
  imports: [FormsModule, TableModule, MultiSelectModule, SelectModule],
  host: { class: 'inline-flex shrink-0' },
  template: `
    @if (config().enabled) {
      @if (config().type === 'select') {
        <p-column-filter
          [field]="config().field"
          display="menu"
          matchMode="in"
          [showMatchModes]="false"
          [showOperator]="false"
          [showAddButton]="false"
          [showApplyButton]="false"
          [hideOnClear]="true"
          [ariaLabel]="'Filter ' + config().label"
        >
          <ng-template #filter let-value let-apply="filterCallback">
          <p-select
            [ngModel]="value"
            [options]="config().options"
            optionLabel="label"
            optionValue="value"
            placeholder="Any"
            [multiple]="true"
            [filter]="true"
            [showClear]="true"
            appendTo="body"
            [ariaLabel]="'Filter ' + config().label"
            class="w-full min-w-56"
            (onChange)="apply($event.value)"
            (onClear)="apply(null)"
          />
          </ng-template>
        </p-column-filter>
      } @else {
        <p-column-filter
          [type]="config().type"
          [field]="config().field"
          display="menu"
          [matchMode]="
            config().type === 'text' ? 'contains' : config().type === 'date' ? 'dateIs' : 'equals'
          "
          [currency]="config().currency"
          [maxFractionDigits]="config().currency ? 2 : 6"
          [showOperator]="false"
          [showAddButton]="false"
          [hideOnClear]="true"
          [ariaLabel]="'Filter ' + config().label"
        />
      }
    }
  `,
})
export class TableColumnFilter {
  config = input.required<TableColumnFilterModel>();
}
