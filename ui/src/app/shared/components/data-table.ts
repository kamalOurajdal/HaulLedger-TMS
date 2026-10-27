import { CommonModule } from '@angular/common';
import { Component, computed, effect, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Table, TableFilterEvent, TableModule } from 'primeng/table';
import { LoadingSkeleton } from './presentation-state';
import { TableColumnFilter } from './table-column-filter';
import {
  FilterableColumn,
  activeColumnFilters,
  buildColumnFilters,
  prepareTableRows,
  serializeColumnFilters,
} from './table-filtering';
import { SHARED } from './ui';
export interface Column extends FilterableColumn {
  field: string;
  label: string;
  type?: 'money' | 'date' | 'status' | 'load' | 'truck' | 'number' | 'link';
  route?: string;
  idField?: string;
}
@Component({
  selector: 'app-data-table',
  imports: [
    LoadingSkeleton,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    TableModule,
    TableColumnFilter,
    ...SHARED,
  ],
  templateUrl: './data-table.html',
})
export class DataTable {
  loading = input(false);
  serverFiltered = input(false);
  resource = input('');
  filterOptions = input<Record<string, string[]>>({});
  columnFilters = output<string>();
  filterOpened = output<string>();
  rows = input<any[]>([]);
  columns = input<Column[]>([]);
  action = input('');
  activate = output<any>();
  table = viewChild(Table);
  activeFilters = signal(0);
  filters = computed(() =>
    buildColumnFilters(this.columns(), this.rows(), {
      resource: this.resource(),
      records: this.filterOptions(),
    }),
  );
  listLoading = this.loading;
  tableRows = computed(() => prepareTableRows(this.rows(), this.columns()));

  constructor() {
    let previous = '';
    effect(() => {
      const schema = JSON.stringify(this.columns());
      if (previous && previous !== schema) this.clearFilters();
      previous = schema;
    });
  }
  onFilter(event: TableFilterEvent) {
    this.activeFilters.set(activeColumnFilters(event.filters));
    if (!this.serverFiltered()) return;
    const filters = serializeColumnFilters(event.filters, this.columns());
    this.columnFilters.emit(filters.length ? JSON.stringify(filters) : '');
  }

  clearFilters() {
    this.table()?.clear();
    this.activeFilters.set(0);
    if (this.serverFiltered()) this.columnFilters.emit('');
  }
}
