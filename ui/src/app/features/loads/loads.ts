import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TabsModule } from 'primeng/tabs';
import { AppRessource } from '../../core/config/domain-options';
import { ResourceStatisticsBase } from '../../shared/components/base/resource-statistics.base';
import { SHARED } from '../../shared/components/ui';
import { LoadsService } from './loads.service';

import { ObservableValue } from '../../shared/components/base/resource-page.base';
import { LoadsTable } from './loads-table';
@Component({
  selector: 'app-loads',
  imports: [
    LoadsTable,
    CommonModule,
    FormsModule,
    ButtonModule,
    DatePickerModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    SelectModule,
    SkeletonModule,
    TabsModule,

    ...SHARED,
  ],
  templateUrl: './loads.html',
})
export class Loads extends ResourceStatisticsBase<
  ObservableValue<ReturnType<LoadsService['stats']>>
> {
  constructor() {
    super(AppRessource.LOADS, inject(LoadsService));
  }
}
