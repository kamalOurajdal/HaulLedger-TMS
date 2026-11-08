import { DocumentActionsService } from '../documents/document-actions.service';
import { ResourceActionsService } from '../../core/services/resource-actions.service';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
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
import { DataTable } from '../../shared/components/data-table';
import { SHARED } from '../../shared/components/ui';
import { Load } from './loads.models';
import { LoadsService } from './loads.service';

@Component({
  selector: 'app-loads',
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
  templateUrl: './loads.html',
})
export class Loads extends ResourcePageBase<
  Load,
  ObservableValue<ReturnType<LoadsService['stats']>>
> {
  private readonly resourceActions = inject(ResourceActionsService);
  readonly documentActions = inject(DocumentActionsService);
  readonly rowActions = (record: Load) => this.resourceActions.loadMenuItems(record);
  constructor() {
    super(AppRessource.LOADS, inject(LoadsService));
  }
}
