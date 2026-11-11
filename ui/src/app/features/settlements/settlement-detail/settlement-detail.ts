import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { firstValueFrom, tap } from 'rxjs';
import { AppRessource } from '../../../core/config/domain-options';
import { ActionsService } from '../../../core/services/actions.service';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { SHARED } from '../../../shared/components/ui';
import { recordLabel } from '../../../shared/utils/record-label';
import { DetailLoading } from '../../detail-loading';
import { SettlementsActions } from '../settlements-actions';
import { DriverSettlement, SettlementLineItem } from '../settlements.models';
import { SettlementsService } from '../settlements.service';

@Component({
  providers: [SettlementsActions],
  selector: 'app-settlement-detail',
  imports: [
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
  readonly rowActions = inject(SettlementsActions);
  readonly settlementsTableActions = this.rowActions.settlementsTableActions;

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
}
