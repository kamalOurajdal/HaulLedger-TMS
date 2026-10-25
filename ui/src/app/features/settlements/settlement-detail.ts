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
import { toSignal } from '@angular/core/rxjs-interop';
@Component({
  selector: 'app-settlement-detail',
  imports: [CommonModule, FormsModule, RouterLink, ButtonModule, ...SHARED, RelationshipStrip],
  templateUrl: './settlement-detail.html',
})
export class SettlementDetail {
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  id = computed(() => this.params()?.get('id') || '');
  settlement = computed(() => this.data.settlements().find((s) => s.id === this.id()));
  lines = computed(() => this.data.settlementLines().filter((l) => l.settlementId === this.id()));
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
