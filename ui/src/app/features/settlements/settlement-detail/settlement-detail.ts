import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TooltipModule } from 'primeng/tooltip';
import { firstValueFrom, tap } from 'rxjs';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { ApiClient } from '../../../data-access/http/api-client';
import { RecordAction } from '../../../domain/models/record-state';
import { TableAction } from '../../../shared/components/data-table';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { HasAccessPipe } from '../../../shared/pipes/has-access.pipe';
import { recordLabel } from '../../../shared/utils/record-label';
import { DetailLoading } from '../../detail-loading';
import { DriverSettlement, SettlementLineItem } from '../settlements.models';
import { SettlementsService } from '../settlements.service';

@Component({
  selector: 'app-settlement-detail',
  imports: [
    HasAccessPipe,
    TooltipModule,
    DetailLoading,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    ...SHARED,
    RelationshipStrip,
  ],
  templateUrl: './settlement-detail.html',
})
export class SettlementDetail extends ResourceDetailBase<DriverSettlement, SettlementsService> {
  constructor() {
    super(AppRessource.SETTLEMENTS, inject(SettlementsService));
  }

  readonly recordLabel = recordLabel;
  private readonly commandDestroy = inject(DestroyRef);
  readonly readSettlementLines = computed<SettlementLineItem[]>(
    () => this.readDetail()?.settlementLineItem_settlement ?? [],
  );
  readonly a = this.actionService;
  readonly id = this.recordId;
  settlement = this.readDetail;
  lines = this.readSettlementLines;
  advances = computed(() =>
    this.lines()
      .filter((l) => l.type === 'ADVANCE')
      .reduce((sum, line) => sum + Number(line.amount), 0),
  );
  async approve() {
    await this.a.run(async () => {
      await firstValueFrom(
        this.data.approveSettlement(this.id()).pipe(
          tap(() => this.refresh()),
          takeUntilDestroyed(this.commandDestroy),
        ),
      );
      this.a.notify('Settlement approved.');
    });
  }
  pay() {
    this.a.confirm('Mark this settlement paid?', async () => {
      await firstValueFrom(
        this.data.paySettlement(this.id()).pipe(
          tap(() => this.refresh()),
          takeUntilDestroyed(this.commandDestroy),
        ),
      );
      this.a.notify('Settlement and source adjustments marked settled. No funds were transferred.');
    });
  }

  readonly commands = inject(ActionsService);
  private readonly actionRouter = inject(Router);
  private readonly actionApi = inject(ApiClient);

  readonly settlementsTableActions: TableAction<DriverSettlement>[] = [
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
