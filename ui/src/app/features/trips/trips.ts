import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';

import { AppRessource } from '../../core/config/domain-options';
import { DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';

import { Trip } from './trips.models';
import { TripsService } from './trips.service';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';

@Component({
  selector: 'app-trips',
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectModule,
    RemotePageState,
    DataTable,
    ...SHARED,
  ],
  templateUrl: './trips.html',
})
export class Trips extends ResourcePageBase<
  Trip,
  ObservableValue<ReturnType<TripsService['stats']>>
> {
  constructor() {
    super(AppRessource.TRIPS, inject(TripsService));
  }
}
