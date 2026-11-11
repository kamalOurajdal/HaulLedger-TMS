import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ApiClient } from '../../data-access/http/api-client';
import { RecordAction } from '../../domain/models/record-state';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { DataTable, TableAction } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { recordLabel } from '../../shared/utils/record-label';
import { DriverSettlement } from './settlements.models';
import { SettlementsService } from './settlements.service';

@Component({
  selector: 'app-settlements',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './settlements.html',
})
export class Settlements extends ResourcePageBase<
  DriverSettlement,
  ObservableValue<ReturnType<SettlementsService['stats']>>
> {
  constructor() {
    super(AppRessource.SETTLEMENTS, inject(SettlementsService));
  }

  readonly recordLabel = recordLabel;
  readonly displayRows = computed(() =>
    this.rows().map((s) => ({
      ...s,
      driver: this.recordLabel(s.driver),
      period: s.periodStart + ' → ' + s.periodEnd,
    })),
  );

  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);
  private readonly actionApi = inject(ApiClient);

  readonly settlementsTableActions: TableAction<Omit<DriverSettlement, 'driver'>>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'View details',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.actionRouter.navigate(['/settlements', row.id]),
    },
    {
      icon: 'pi pi-check',
      tooltip: 'Approve',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'DRAFT',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.confirmFor(AppRessource.SETTLEMENTS, 'Approve this settlement?', () =>
          this.commands.mutate(
            this.actionApi.post(`settlements/${row.id}/approve`, {}),
            'Settlement approved.',
          ),
        ),
    },
    {
      icon: 'pi pi-dollar',
      tooltip: 'Mark paid',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      visible: (row) => row.status === 'APPROVED',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.confirmFor(AppRessource.SETTLEMENTS, 'Mark paid this settlement?', () =>
          this.commands.mutate(
            this.actionApi.post(`settlements/${row.id}/pay`, {
              paidDate: new Date().toISOString(),
            }),
            'Settlement marked paid. No funds were transferred.',
          ),
        ),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(
          AppRessource.SETTLEMENTS,
          row,
          row.settlementNumber,
          RecordAction.DELETE,
        ),
    },
  ];
}
