import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { DataTable } from '../../shared/components/data-table';
import { SHARED } from '../../shared/components/ui';
import { RemoteSelect } from '../../shared/forms/remote-select';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { ExpensesService } from './expenses.service';

import { ActionsService } from '../../core/services/actions.service';
import { expenseColumns } from '../../shared/components/domain-columns';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: ExpensesService }],
  selector: 'app-expenses',
  imports: [
    RemoteSelect,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './expenses.html',
})
export class Expenses {
  private remoteFilters = bindRemoteFilters(() => ({
    search: this.query(),
    categoryId: this.category(),
    truckId: this.truck(),
    tripId: this.trip(),
  }));
  data = inject(ExpensesService);
  a = inject(ActionsService);
  query = signal('');
  category = signal('');
  truck = signal('');
  trip = signal('');
  columns = expenseColumns;
  categories = computed(() => this.data.expenseCategories().filter((c) => c.active && c.parentId));
  filtered = computed(() => this.data.expenses());
  total = computed(() => this.filtered().reduce((s, e) => s + Number(e.amount), 0));
  adjustments = computed(() =>
    this.filtered()
      .filter((e) => this.data.expenseAdjustment(e)?.status !== 'SETTLED')
      .reduce((s, e) => s + Number(this.data.expenseAdjustment(e)?.amount ?? 0), 0),
  );
  missing = computed(() => this.filtered().filter((e) => e.receipt === 'Missing').length);
}
