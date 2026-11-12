import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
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
  approve() {
    const settlement = this.settlement();
    if (settlement) this.rowActions.approveSettlement(settlement);
  }
  pay() {
    const settlement = this.settlement();
    if (settlement) this.rowActions.paySettlement(settlement);
  }

  readonly commands = inject(ActionsService);
}
