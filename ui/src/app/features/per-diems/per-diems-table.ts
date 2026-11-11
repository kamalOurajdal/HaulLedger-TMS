import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { PerDiemsActions } from './per-diems-actions';
import { perDiemsTableColumns } from './per-diems-table-columns';
import { PerDiemEntry, PerDiemStatus } from './per-diems.models';
import { PerDiemsService } from './per-diems.service';

import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { PerDiemPage } from './per-diems.service';
@Component({
  providers: [PerDiemsActions],
  selector: 'app-per-diems-table',
  imports: [
    CommonModule,
    FormsModule,
    ...SHARED,
    ButtonModule,
    InputTextModule,
    DataTable,
    RemotePageState,
  ],
  templateUrl: './per-diems-table.html',
})
export class PerDiemsTable extends ResourceTableBase<PerDiemEntry, PerDiemPage> {
  readonly rowActions = inject(PerDiemsActions);
  readonly perDiemsTableActions = this.rowActions.perDiemsTableActions;

  override readonly displayColumns = computed(
    () => perDiemsTableColumns[this.view()] ?? this.columns,
  );
  constructor() {
    super(AppRessource.PER_DIEMS, inject(PerDiemsService), 25);
  }
  summary(status: PerDiemStatus) {
    return this.listState()?.value?.summary[status] ?? { count: 0, amount: 0 };
  }
  readonly commands = inject(ActionsService);
}
