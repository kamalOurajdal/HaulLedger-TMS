import { CommonModule } from '@angular/common';
import { Component, inject, input } from '@angular/core';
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
import { ActionsService } from '../../core/services/actions.service';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { DataTable } from '../../shared/components/data-table';
import { SHARED } from '../../shared/components/ui';
import { Trip } from '../trips/trips.models';
import { LoadsActions } from './loads-actions';
import { Load } from './loads.models';
import { LoadsService } from './loads.service';

@Component({
  providers: [LoadsActions],
  selector: 'app-loads-table',
  imports: [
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
    DataTable,
    ...SHARED,
  ],
  templateUrl: './loads-table.html',
})
export class LoadsTable extends ResourceTableBase<Load> {
  readonly rowActions = inject(LoadsActions);
  readonly loadsTableActions = this.rowActions.loadsTableActions;
  readonly tripContext = input<Trip>();
  constructor() {
    super(AppRessource.LOADS, inject(LoadsService));
  }

  readonly commands = inject(ActionsService);
}
