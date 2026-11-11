import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';

import { AppRessource } from '../../core/config/domain-options';
import { SHARED } from '../../shared/components/ui';

import { ResourceStatisticsBase } from '../../shared/components/base/resource-statistics.base';
import { TripsService } from './trips.service';

import { ObservableValue } from '../../shared/components/base/resource-page.base';
import { TripsTable } from './trips-table';
@Component({
  selector: 'app-trips',
  imports: [
    TripsTable,

    DialogModule,
    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectModule,

    ...SHARED,
  ],
  templateUrl: './trips.html',
})
export class Trips extends ResourceStatisticsBase<
  ObservableValue<ReturnType<TripsService['stats']>>
> {
  constructor() {
    super(AppRessource.TRIPS, inject(TripsService));
  }
}
