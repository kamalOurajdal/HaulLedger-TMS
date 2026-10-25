import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Component, inject, signal, effect } from '@angular/core';
import { SelectModule } from 'primeng/select';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PaginatorModule } from 'primeng/paginator';
import { SHARED } from '../../shared/components/ui';
import { DataTable, Column } from '../../shared/components/data-table';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ApiClient } from '../../data-access/http/api-client';
import { WorkspacePage } from '../../data-access/http/workspace.repository';
import { financialSummary } from '../../data-access/http/dto-mappers';
@Component({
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
  data = inject(WorkspaceService);
  private api = inject(ApiClient);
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
        const f = financialSummary(await this.api.read('reports/profitability'));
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
        const response = await this.api.read<WorkspacePage>('workspace/' + resource, {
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
