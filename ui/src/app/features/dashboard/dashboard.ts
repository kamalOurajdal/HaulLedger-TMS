import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DataTable } from '../../shared/components/data-table';
import { SHARED } from '../../shared/components/ui';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { DashboardService } from './dashboard.service';

import { ActionsService } from '../../core/services/actions.service';
import { tripColumns } from '../../shared/components/domain-columns';
import { LoadTable } from '../../shared/components/load-table';
import { MetricBars } from '../../shared/components/metric-bars';
import { tripRow } from '../../shared/utils/view-rows';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: DashboardService }],
  selector: 'app-dashboard',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    ...SHARED,
    DataTable,
    LoadTable,
    MetricBars,
  ],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  data = inject(DashboardService);
  a = inject(ActionsService);
  financial = computed(() => this.data.companyFinance());
  recent = computed(() =>
    [...this.data.trips()]
      .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))
      .slice(0, 5)
      .map((t) => tripRow(this.data, t)),
  );
  tripColumns = tripColumns;
  profitLoads = computed(() =>
    [...this.data.loadRows()].sort((a, b) => b.profit - a.profit).slice(0, 4),
  );
  outstanding = computed(() => Number(this.data.repository.dashboard()['outstandingBalance'] ?? 0));
  widgets = computed(() => [
    {
      title: 'Active trips',
      value: this.data.repository.dashboard()['activeTrips'] ?? 0,
      icon: 'pi-directions',
      link: '/trips',
    },
    {
      title: 'Available loads',
      value: this.data.repository.dashboard()['availableLoads'] ?? 0,
      icon: 'pi-box',
      link: '/loads',
    },
    {
      title: 'Invoices overdue',
      value: this.data.repository.dashboard()['overdueInvoices'] ?? 0,
      icon: 'pi-clock',
      link: '/invoices',
    },
    {
      title: 'Settlements pending',
      value: this.data.repository.dashboard()['openSettlements'] ?? 0,
      icon: 'pi-wallet',
      link: '/settlements',
    },
    {
      title: 'Maintenance due',
      value: this.data.repository.dashboard()['maintenanceDue'] ?? 0,
      icon: 'pi-wrench',
      link: '/maintenance',
    },
  ]);
  bridge = computed(() => [
    { label: 'Gross revenue', value: this.financial().revenue },
    { label: 'Ledger expenses (includes fuel & maintenance)', value: this.financial().expenses },
    { label: 'Driver costs', value: this.financial().driverCost },
    { label: 'Allocated operating costs', value: this.financial().operatingCost },
    { label: 'Estimated profit', value: this.financial().profit },
  ]);
}
