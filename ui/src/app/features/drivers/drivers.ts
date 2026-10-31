import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource } from '../../core/config/domain-options';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { Driver } from './drivers.models';
import { DriversService } from './drivers.service';

@Component({
  selector: 'app-drivers',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './drivers.html',
})
export class Drivers extends ResourcePageBase<
  Driver,
  ObservableValue<ReturnType<DriversService['stats']>>
> {
  constructor() {
    super(AppRessource.DRIVERS, inject(DriversService));
  }

}
