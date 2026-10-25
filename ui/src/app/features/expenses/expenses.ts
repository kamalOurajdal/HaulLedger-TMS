import { RemoteSelect } from '../../shared/forms/remote-select';
import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { ButtonModule } from 'primeng/button';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Component, inject, computed, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SHARED } from '../../shared/components/ui';
import { DataTable, Column } from '../../shared/components/data-table';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
import { RelationshipStrip } from '../../shared/components/relationship-strip';
import {
  expenseColumns,
  fuelColumns,
  invoiceColumns,
  documentColumns,
} from '../../shared/components/domain-columns';
import { fuelRow, invoiceRow } from '../../shared/utils/view-rows';
@Component({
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
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  query = signal('');
  category = signal('');
  truck = signal('');
  trip = signal('');
  columns = expenseColumns;
  categories = computed(() =>
    this.data.expenseCategories().filter((c) => c.isActive && c.parentId),
  );
  filtered = computed(() => this.data.expenses());
  total = computed(() => this.filtered().reduce((s, e) => s + e.amount, 0));
  adjustments = computed(() =>
    this.filtered()
      .filter((e) => e.driverAdjustmentStatus !== 'SETTLED')
      .reduce((s, e) => s + e.driverAdjustmentAmount, 0),
  );
  missing = computed(() => this.filtered().filter((e) => !e.receiptDocumentId).length);
}
