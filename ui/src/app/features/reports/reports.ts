import { ApiClient } from '../../data-access/http/api-client';
import { WorkspacePage } from '../../data-access/http/workspace.repository';
import { financialSummary } from '../../data-access/http/dto-mappers';
import { PaginatorModule } from 'primeng/paginator';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { Component, inject } from '@angular/core';
import { DialogModule } from 'primeng/dialog';
import { SHARED } from '../../shared/components/ui';
import { DataTable, Column } from '../../shared/components/data-table';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
@Component({
  selector: 'app-reports',
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    ...SHARED,
    DialogModule,
    DataTable,
    PaginatorModule,
  ],
  templateUrl: './reports.html',
})
export class Reports {
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  private api = inject(ApiClient);
  period = 'All recorded dates';
  loading = false;
  error = '';
  page = 1;
  total = 0;
  private version = 0;
  selected = '';
  visible = false;
  reportRows: any[] = [];
  reportColumns: Column[] = [];
  reports = [
    {
      name: 'Profit & Loss',
      icon: 'pi-chart-line',
      description: 'What came in, what went out, and what you kept.',
    },
    {
      name: 'Loads',
      icon: 'pi-box',
      description: 'Every trip, rate, mile, and delivery in one view.',
    },
    {
      name: 'Truck Performance',
      icon: 'pi-truck',
      description: 'Compare earnings and operating costs by truck.',
    },
    {
      name: 'Driver Performance',
      icon: 'pi-users',
      description: 'Loads, miles, and revenue across your team.',
    },
    {
      name: 'Fuel',
      icon: 'pi-gauge',
      description: 'Fuel spending, fill-ups, and efficiency trends.',
    },
    {
      name: 'Maintenance',
      icon: 'pi-wrench',
      description: 'Service history and the cost of staying road-ready.',
    },
    {
      name: 'Expense Summary',
      icon: 'pi-wallet',
      description: 'See where every operating dollar goes.',
    },
    {
      name: 'Customer Performance',
      icon: 'pi-building',
      description: 'Find the relationships that drive your best returns.',
    },
    {
      name: 'Mileage',
      icon: 'pi-map',
      description: 'Loaded and total miles across your operation.',
    },
    {
      name: 'Deadhead',
      icon: 'pi-directions',
      description: 'Understand the miles that are costing you money.',
    },
  ];
  async preview(name: string, page = 1) {
    this.selected = name;
    this.visible = true;
    this.page = page;
    this.loading = true;
    this.error = '';
    this.reportRows = [];
    const version = ++this.version;
    const money = (field: string, label: string): Column => ({ field, label, type: 'money' });
    try {
      if (name === 'Profit & Loss') {
        const f = financialSummary(await this.api.read('reports/profitability'));
        if (version !== this.version) return;
        this.reportRows = [
          { name: 'Gross revenue', value: f.revenue },
          { name: 'Ledger expenses', value: -f.expenses },
          { name: 'Driver costs', value: -f.driverCost },
          { name: 'Operating allowance and per diem', value: -f.operatingCost },
          { name: 'Estimated net profit', value: f.profit },
        ];
        this.reportColumns = [{ field: 'name', label: 'Category' }, money('value', 'Amount')];
        this.total = 5;
      } else {
        const resource =
          (
            {
              'Truck Performance': 'trucks',
              'Driver Performance': 'drivers',
              'Customer Performance': 'customers',
              Fuel: 'fuel',
              Maintenance: 'maintenance',
              'Expense Summary': 'expenses',
              Mileage: 'trips',
              Deadhead: 'trips',
            } as Record<string, string>
          )[name] ?? 'loads';
        const response = await this.api.read<WorkspacePage>('workspace/' + resource, {
          page,
          pageSize: 25,
        });
        if (version !== this.version) return;
        this.total = response.meta.total;
        if (['trucks', 'drivers', 'customers', 'loads', 'trips'].includes(resource)) {
          const kind = resource.slice(0, -1);
          this.reportRows = response.data.map((row) => {
            const f = financialSummary(response.financials?.[kind + ':' + row['id']]);
            return {
              id: row['id'],
              name:
                row['unitNumber'] ??
                row['name'] ??
                row['loadNumber'] ??
                row['tripNumber'] ??
                [row['firstName'], row['lastName']].join(' '),
              revenue: f.revenue,
              costs: f.revenue - f.profit,
              profit: f.profit,
              miles: f.totalMiles,
              deadheadMiles: f.deadheadMiles,
            };
          });
          this.reportColumns = [
            { field: 'name', label: 'Record' },
            money('revenue', 'Revenue'),
            money('costs', 'Costs'),
            money('profit', 'Profit'),
            { field: 'miles', label: 'Miles', type: 'number' },
            ...(resource === 'trips'
              ? [{ field: 'deadheadMiles', label: 'Deadhead miles', type: 'number' } as Column]
              : []),
          ];
        } else {
          this.reportRows = response.data.map((row) => ({
            id: row['id'],
            date: row['date'] ?? row['serviceDate'],
            description:
              row['description'] ??
              row['serviceType'] ??
              [row['city'], row['state']].filter(Boolean).join(', '),
            vendor: row['vendor']?.name ?? '—',
            amount: Number(row['amount'] ?? row['totalAmount'] ?? row['cost']),
            gallons: Number(row['gallons'] ?? 0),
          }));
          this.reportColumns = [
            { field: 'date', label: 'Date', type: 'date' },
            { field: 'description', label: 'Description' },
            { field: 'vendor', label: 'Vendor' },
            money('amount', 'Amount'),
            ...(resource === 'fuel'
              ? [{ field: 'gallons', label: 'Gallons', type: 'number' } as Column]
              : []),
          ];
        }
      }
    } catch (error) {
      if (version === this.version) this.error = (error as Error).message;
    } finally {
      if (version === this.version) this.loading = false;
    }
  }
}
