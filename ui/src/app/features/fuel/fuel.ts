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
import { MetricBars } from '../../shared/components/metric-bars';
@Component({
  selector: 'app-fuel',
  imports: [
    RemoteSelect,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
    MetricBars,
  ],
  templateUrl: './fuel.html',
})
export class Fuel {
  private remoteFilters = bindRemoteFilters(() => ({
    search: this.query(),
    truckId: this.truck(),
  }));
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  truck = signal('');
  query = signal('');
  rows = computed(() => this.data.fuels().map((f) => fuelRow(this.data, f)));
  columns = fuelColumns;
  spend = computed(() => this.rows().reduce((s, f) => s + f.totalAmount, 0));
  gallons = computed(() => this.rows().reduce((s, f) => s + f.gallons, 0));
  miles = computed(() =>
    this.data
      .trips()
      .filter((t) => !this.truck() || t.truckId === this.truck())
      .reduce((s, t) => s + this.data.tripFinance(t.id).totalMiles, 0),
  );
  byState = computed(() =>
    [...new Set(this.rows().map((f) => f.state || 'Unknown'))].map((state) => ({
      label: state,
      value: this.rows()
        .filter((f) => (f.state || 'Unknown') === state)
        .reduce((s, f) => s + f.totalAmount, 0),
    })),
  );
  byDate = computed(() =>
    [...new Set(this.rows().map((f) => f.date))].sort().map((date) => ({
      label: date.slice(5),
      value: this.rows()
        .filter((f) => f.date === date)
        .reduce((s, f) => s + f.totalAmount, 0),
    })),
  );
  mpg = computed(() =>
    this.data
      .trucks()
      .filter((t) => !this.truck() || t.id === this.truck())
      .map((t) => {
        const miles = this.data
            .trips()
            .filter((x) => x.truckId === t.id)
            .reduce((s, x) => s + this.data.tripFinance(x.id).totalMiles, 0),
          g = this.rows()
            .filter((f) => f.truckId === t.id)
            .reduce((s, f) => s + f.gallons, 0);
        return { label: t.name, value: g ? miles / g : 0 };
      }),
  );
  cost = computed(() =>
    this.data
      .trucks()
      .filter((t) => !this.truck() || t.id === this.truck())
      .map((t) => {
        const miles = this.data
            .trips()
            .filter((x) => x.truckId === t.id)
            .reduce((s, x) => s + this.data.tripFinance(x.id).totalMiles, 0),
          spend = this.rows()
            .filter((f) => f.truckId === t.id)
            .reduce((s, f) => s + f.totalAmount, 0);
        return { label: t.name, value: miles ? spend / miles : 0 };
      }),
  );
}
