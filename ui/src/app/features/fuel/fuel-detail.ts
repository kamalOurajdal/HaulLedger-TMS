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
  selector: 'app-fuel-detail',
  imports: [CommonModule, FormsModule, RouterLink, ButtonModule, ...SHARED, RelationshipStrip],
  templateUrl: './fuel-detail.html',
})
export class FuelDetail {
  data = inject(WorkspaceService);
  a = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  fuel = computed(() => this.data.fuels().find((f) => f.id === this.params()?.get('id')));
}
