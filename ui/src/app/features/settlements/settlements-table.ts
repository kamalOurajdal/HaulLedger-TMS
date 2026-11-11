import { InputTextModule } from 'primeng/inputtext';
import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { recordLabel } from '../../shared/utils/record-label';
import { SettlementsActions } from './settlements-actions';
import { settlementsTableColumns } from './settlements-table-columns';
import { DriverSettlement } from './settlements.models';
import { SettlementsService } from './settlements.service';

@Component({
  providers: [SettlementsActions],
  selector: 'app-settlements-table',
  imports: [
    InputTextModule,
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './settlements-table.html',
})
export class SettlementsTable extends ResourceTableBase<DriverSettlement> {
  readonly rowActions = inject(SettlementsActions);
  readonly settlementsTableActions = this.rowActions.settlementsTableActions;

  override readonly displayColumns = computed(
    () => settlementsTableColumns[this.view()] ?? this.columns,
  );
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
}
