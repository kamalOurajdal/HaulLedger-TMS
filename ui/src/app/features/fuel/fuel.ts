import { FormMode } from '../../shared/forms/form-dialog-data';
import { FuelForm } from './fuel-form/fuel-form';
import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ResourceStatisticsBase } from '../../shared/components/base/resource-statistics.base';
import { SHARED } from '../../shared/components/ui';
import { FuelService } from './fuel.service';

import { ObservableValue } from '../../shared/components/base/resource-page.base';
import { FuelTable } from './fuel-table';
@Component({
  selector: 'app-fuel',
  imports: [
    FuelTable,

    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
  ],
  templateUrl: './fuel.html',
})
export class Fuel extends ResourceStatisticsBase<
  ObservableValue<ReturnType<FuelService['stats']>>
> {
  readonly FuelForm = FuelForm;
  readonly FormMode = FormMode;
  constructor() {
    super(AppRessource.FUEL, inject(FuelService));
  }
}
