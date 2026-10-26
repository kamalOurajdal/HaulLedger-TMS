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
import { FuelService } from './fuel.service';

import { ActionsService } from '../../core/services/actions.service';
import { fuelColumns } from '../../shared/components/domain-columns';
import { MetricBars } from '../../shared/components/metric-bars';
import { fuelRow } from '../../shared/utils/view-rows';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: FuelService }],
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
  data = inject(FuelService);
  a = inject(ActionsService);
  truck = signal('');
  query = signal('');
  rows = computed(() => this.data.fuels().map((f) => fuelRow(this.data, f)));
  columns = fuelColumns;
  spend = computed(() => this.rows().reduce((s, f) => s + Number(f.totalAmount), 0));
  gallons = computed(() => this.rows().reduce((s, f) => s + Number(f.gallons), 0));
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
        .reduce((s, f) => s + Number(f.totalAmount), 0),
    })),
  );
  byDate = computed(() =>
    [...new Set(this.rows().map((f) => f.date))].sort().map((date) => ({
      label: date.slice(5),
      value: this.rows()
        .filter((f) => f.date === date)
        .reduce((s, f) => s + Number(f.totalAmount), 0),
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
            .reduce((s, f) => s + Number(f.gallons), 0);
        return { label: t.unitNumber, value: g ? miles / g : 0 };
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
            .reduce((s, f) => s + Number(f.totalAmount), 0);
        return { label: t.unitNumber, value: miles ? spend / miles : 0 };
      }),
  );
}
