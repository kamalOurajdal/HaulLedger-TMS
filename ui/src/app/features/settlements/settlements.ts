import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { recordLabel } from '../../shared/utils/record-label';
import { DriverSettlement } from './settlements.models';
import { SettlementsService } from './settlements.service';
import { AppRessource } from '../../core/config/domain-options';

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
}
