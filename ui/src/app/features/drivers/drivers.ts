import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ResourceStatisticsBase } from '../../shared/components/base/resource-statistics.base';
import { SHARED } from '../../shared/components/ui';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { DriverForm } from './driver-form/driver-form';
import { DriversService } from './drivers.service';

import { ObservableValue } from '../../shared/components/base/resource-page.base';
import { DriversTable } from './drivers-table';
@Component({
  selector: 'app-drivers',
  imports: [
    DriversTable,

    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectModule,
    ...SHARED,
  ],
  templateUrl: './drivers.html',
})
export class Drivers extends ResourceStatisticsBase<
  ObservableValue<ReturnType<DriversService['stats']>>
> {
  readonly DriverForm = DriverForm;
  readonly FormMode = FormMode;
  constructor() {
    super(AppRessource.DRIVERS, inject(DriversService));
  }
}
