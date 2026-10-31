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
import { FuelTransaction } from './fuel.models';
import { FuelService } from './fuel.service';

@Component({
  selector: 'app-fuel',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    SelectModule,
    InputTextModule,
    ...SHARED,
    DataTable,
  ],
  templateUrl: './fuel.html',
})
export class Fuel extends ResourcePageBase<
  FuelTransaction,
  ObservableValue<ReturnType<FuelService['stats']>>
> {
  constructor() {
    super(AppRessource.FUEL, inject(FuelService));
  }
}
