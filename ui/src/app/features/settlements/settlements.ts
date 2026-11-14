import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ResourceStatisticsBase } from '../../shared/components/base/resource-statistics.base';
import { SHARED } from '../../shared/components/ui';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { SettlementForm } from './settlement-form/settlement-form';
import { SettlementsService } from './settlements.service';

import { ObservableValue } from '../../shared/components/base/resource-page.base';
import { SettlementsTable } from './settlements-table';
@Component({
  selector: 'app-settlements',
  imports: [SettlementsTable, CommonModule, FormsModule, ButtonModule, SelectModule, ...SHARED],
  templateUrl: './settlements.html',
})
export class Settlements extends ResourceStatisticsBase<
  ObservableValue<ReturnType<SettlementsService['stats']>>
> {
  readonly SettlementForm = SettlementForm;
  readonly FormMode = FormMode;
  constructor() {
    super(AppRessource.SETTLEMENTS, inject(SettlementsService));
  }
}
