import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { Column, DataTable } from '../../shared/components/data-table';
import { SHARED } from '../../shared/components/ui';
import { RemoteSelect } from '../../shared/forms/remote-select';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { SettlementsService } from './settlements.service';

import { SETTLEMENT_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: SettlementsService }],
  selector: 'app-settlements',
  imports: [
    RemoteSelect,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './settlements.html',
})
export class Settlements {
  private remoteFilters = bindRemoteFilters(() => ({
    driverId: this.driver(),
    status: this.status(),
  }));
  data = inject(SettlementsService);
  a = inject(ActionsService);
  driver = signal('');
  status = signal('');
  statuses = [...SETTLEMENT_STATUSES];
  rows = computed(() =>
    this.data.settlements().map((s) => ({
      ...s,
      driver: this.data.label(s.driverId, 'driver'),
      period: s.periodStart + ' → ' + s.periodEnd,
    })),
  );
  pending = computed(() =>
    this.data
      .settlements()
      .filter((s) => s.status !== 'PAID')
      .reduce((s, x) => s + Number(x.netPay), 0),
  );
  paid = computed(() =>
    this.data
      .settlements()
      .filter((s) => s.status === 'PAID')
      .reduce((s, x) => s + Number(x.netPay), 0),
  );
  columns: Column[] = [
    {
      field: 'settlementNumber',
      idField: 'id',
      label: 'Settlement #',
      type: 'link',
      route: '/settlements',
    },
    { field: 'driver', label: 'Driver', type: 'link', route: '/drivers', idField: 'driverId' },
    { field: 'period', label: 'Period' },
    { field: 'grossPay', label: 'Load pay', type: 'money' },
    { field: 'reimbursements', label: 'Reimbursements', type: 'money' },
    { field: 'perDiem', label: 'Per diem', type: 'money' },
    { field: 'deductions', label: 'Deductions', type: 'money' },
    { field: 'netPay', label: 'Net pay', type: 'money' },
    { field: 'status', label: 'Status', type: 'status' },
  ];
}
