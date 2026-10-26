import { CommonModule } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PaginatorModule } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { Column, DataTable } from '../../shared/components/data-table';
import { SHARED } from '../../shared/components/ui';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { ProfitabilityService } from './profitability.service';

import { financialSummary } from '../../shared/utils/financial-summary';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: ProfitabilityService }],
  selector: 'app-profitability',
  imports: [
    CommonModule,
    FormsModule,
    SelectModule,
    ButtonModule,
    InputTextModule,
    PaginatorModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './profitability.html',
})
export class Profitability {
  data = inject(ProfitabilityService);
  scope = signal('Company');
  search = signal('');
  scopes = ['Company', 'Truck', 'Trailer', 'Driver', 'Trip', 'Load', 'Customer'];
  groups = signal<Record<string, unknown>[]>([]);
  loading = signal(false);
  error = signal('');
  page = signal(1);
  total = signal(0);
  private version = 0;
  columns: Column[] = [
    { field: 'name', label: 'Entity' },
    { field: 'revenue', label: 'Revenue', type: 'money' },
    { field: 'expenses', label: 'Expenses & costs', type: 'money' },
    { field: 'profit', label: 'Profit', type: 'money' },
    { field: 'miles', label: 'Miles', type: 'number' },
  ];
  financial = () => this.data.companyFinance();
  constructor() {
    effect((onCleanup) => {
      const scope = this.scope(),
        search = this.search();
      const timer = setTimeout(() => void this.load(scope, search, 1), 300);
      onCleanup(() => clearTimeout(timer));
    });
  }
  async load(scope = this.scope(), search = this.search(), page = 1) {
    const version = ++this.version;
    this.loading.set(true);
    this.error.set('');
    this.groups.set([]);
    this.page.set(page);
    try {
      if (scope === 'Company') {
        const f = financialSummary(await this.data.overview());
        if (version !== this.version) return;
        this.groups.set([
          {
            id: 'company',
            name: this.data.company().name,
            revenue: f.revenue,
            expenses: f.revenue - f.profit,
            profit: f.profit,
            miles: f.totalMiles,
          },
        ]);
        this.total.set(1);
      } else {
        const resource = scope === 'Customer' ? 'customers' : scope.toLowerCase() + 's';
        const response = await this.data.records(resource, {
          page,
          pageSize: 25,
          search,
        });
        if (version !== this.version) return;
        this.groups.set(
          response.data.map((row) => {
            const f = financialSummary(
              response.financials?.[scope.toLowerCase() + ':' + row['id']],
            );
            return {
              id: row['id'],
              name:
                row['unitNumber'] ??
                row['name'] ??
                row['tripNumber'] ??
                row['loadNumber'] ??
                [row['firstName'], row['lastName']].join(' '),
              revenue: f.revenue,
              expenses: f.revenue - f.profit,
              profit: f.profit,
              miles: f.totalMiles,
            };
          }),
        );
        this.total.set(response.meta.total);
      }
    } catch (error) {
      if (version === this.version) this.error.set((error as Error).message);
    } finally {
      if (version === this.version) this.loading.set(false);
    }
  }
}
