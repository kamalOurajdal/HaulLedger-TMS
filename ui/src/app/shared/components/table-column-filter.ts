import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TableColumnFilterModel } from './table-filtering';

@Component({
  selector: 'app-table-column-filter',
  imports: [FormsModule, TableModule, MultiSelectModule, SelectModule],
  host: { '(click)': 'opened.emit()', class: 'inline-flex shrink-0' },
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
            <p-multiselect
              (onPanelShow)="opened.emit()"
              [ngModel]="value"
              [options]="config().options"
              optionLabel="label"
              optionValue="value"
              placeholder="Any"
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
  opened = output<void>();
  config = input.required<TableColumnFilterModel>();
}
