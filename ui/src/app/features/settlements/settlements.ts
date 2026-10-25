import { RemoteSelect } from '../../shared/forms/remote-select';
import { bindRemoteFilters } from '../../data-access/http/remote-filters';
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
import { SETTLEMENT_STATUSES } from '../../core/config/domain-options';
@Component({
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
  data = inject(WorkspaceService);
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
      .reduce((s, x) => s + x.netPay, 0),
  );
  paid = computed(() =>
    this.data
      .settlements()
      .filter((s) => s.status === 'PAID')
      .reduce((s, x) => s + x.netPay, 0),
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
