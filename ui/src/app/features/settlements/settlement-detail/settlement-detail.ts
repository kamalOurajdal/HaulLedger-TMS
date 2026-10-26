import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SHARED } from '../../../shared/components/ui';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { SettlementsService } from '../settlements.service';

import { toSignal } from '@angular/core/rxjs-interop';
import { ActionsService } from '../../../core/services/actions.service';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: SettlementsService }],
  selector: 'app-settlement-detail',
  imports: [CommonModule, FormsModule, RouterLink, ButtonModule, ...SHARED, RelationshipStrip],
  templateUrl: './settlement-detail.html',
})
export class SettlementDetail {
  number = Number;
  data = inject(SettlementsService);
  a = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  id = computed(() => this.params()?.get('id') || '');
  settlement = this.data.detail;
  lines = computed(() => this.data.settlementLines().filter((l) => l.settlementId === this.id()));
  advances = computed(() =>
    this.lines()
      .filter((l) => l.type === 'ADVANCE')
      .reduce((sum, line) => sum + Number(line.amount), 0),
  );
  async approve() {
    await this.a.run(async () => {
      await this.data.approveSettlement(this.id());
      this.a.notify('Settlement approved.');
    });
  }
  pay() {
    this.a.confirm('Mark this settlement paid?', async () => {
      await this.data.paySettlement(this.id());
      this.a.notify('Settlement and source adjustments marked settled. No funds were transferred.');
    });
  }
}
