import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Component, inject, signal, effect } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SelectModule } from 'primeng/select';
import { TabsModule } from 'primeng/tabs';
import { PaginatorModule } from 'primeng/paginator';
import { ButtonModule } from 'primeng/button';
import { SHARED } from '../../shared/components/ui';
import { DataTable, Column } from '../../shared/components/data-table';
import { ApiClient, Page } from '../../data-access/http/api-client';
interface Jurisdiction {
  jurisdiction: string;
  totalMiles: number;
  taxableMiles: number;
  taxPaidGallons: number;
}
interface IftaSummary {
  totalMiles: number;
  totalGallons: number;
  unassignedGallons: number;
  fleetMpg: number | null;
  jurisdictions: Jurisdiction[];
}
interface Exception {
  id: string;
  type: string;
  detail: string;
  route: string;
}
@Component({
  selector: 'app-ifta',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    SelectModule,
    TabsModule,
    PaginatorModule,
    ButtonModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './ifta.html',
})
export class Ifta {
  private api = inject(ApiClient);
  private version = 0;
  year = signal(new Date().getUTCFullYear());
  quarter = signal(Math.floor(new Date().getUTCMonth() / 3) + 1);
  tab = signal('summary');
  years = Array.from({ length: 12 }, (_, i) => new Date().getUTCFullYear() - i);
  quarters = [1, 2, 3, 4];
  summary = signal<IftaSummary | null>(null);
  rows = signal<Record<string, unknown>[]>([]);
  exceptions = signal<Exception[]>([]);
  total = signal(0);
  page = signal(1);
  loading = signal(false);
  error = signal('');
  columns: Column[] = [
    { field: 'jurisdiction', label: 'State' },
    { field: 'totalMiles', label: 'Total miles', type: 'number' },
    { field: 'taxableMiles', label: 'Taxable miles', type: 'number' },
    { field: 'taxPaidGallons', label: 'Fuel gallons', type: 'number' },
  ];
  mileageColumns: Column[] = [
    { field: 'date', label: 'Date', type: 'date' },
    { field: 'trip', idField: 'tripId', label: 'Trip', type: 'link', route: '/trips' },
    { field: 'jurisdiction', label: 'State' },
    { field: 'totalMiles', label: 'Miles', type: 'number' },
    { field: 'source', label: 'Source', type: 'status' },
  ];
  fuelColumns: Column[] = [
    { field: 'date', label: 'Date', type: 'date' },
    { field: 'truck', label: 'Truck' },
    { field: 'state', label: 'State' },
    { field: 'gallons', label: 'Gallons', type: 'number' },
    { field: 'totalAmount', label: 'Cost', type: 'money' },
  ];
  constructor() {
    effect(() => {
      const year = this.year(),
        quarter = this.quarter(),
        tab = this.tab();
      void this.load(year, quarter, tab);
    });
  }
  async load(year = this.year(), quarter = this.quarter(), tab = this.tab(), page = 1) {
    const version = ++this.version;
    this.loading.set(true);
    this.error.set('');
    this.rows.set([]);
    this.exceptions.set([]);
    this.page.set(page);
    try {
      const summary = await this.api.read<IftaSummary>('ifta/summary', { year, quarter });
      if (version !== this.version) return;
      this.summary.set(summary);
      if (tab === 'summary') return;
      const dateFrom = new Date(Date.UTC(year, (quarter - 1) * 3, 1)).toISOString(),
        dateTo = new Date(Date.UTC(year, quarter * 3, 1) - 1).toISOString();
      if (tab === 'exceptions') {
        const result = await this.api.read<Page<Exception>>('ifta/exceptions', {
          year,
          quarter,
          page,
          pageSize: 25,
        });
        if (version !== this.version) return;
        this.exceptions.set(result.data);
        this.total.set(result.meta.total);
      } else {
        const result = await this.api.read<Page<Record<string, any>>>(
          'workspace/' + (tab === 'fuel' ? 'fuel' : 'ifta-mileage'),
          { dateFrom, dateTo, page, pageSize: 25, ...(tab === 'fuel' ? { purpose: 'ifta' } : {}) },
        );
        if (version !== this.version) return;
        this.rows.set(
          result.data.map((row) => ({
            ...row,
            truck: row['truck']?.unitNumber,
            trip: row['trip']?.tripNumber,
            totalMiles: Number(row['totalMiles']),
            taxableMiles: Number(row['taxableMiles']),
            gallons: Number(row['gallons']),
            totalAmount: Number(row['totalAmount']),
          })),
        );
        this.total.set(result.meta.total);
      }
    } catch (error) {
      if (version === this.version) {
        this.summary.set(null);
        this.error.set((error as Error).message);
      }
    } finally {
      if (version === this.version) this.loading.set(false);
    }
  }
}
