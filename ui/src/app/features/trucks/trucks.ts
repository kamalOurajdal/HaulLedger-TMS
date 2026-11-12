import { FormMode } from '../../shared/forms/form-dialog-data';
import { TruckForm } from './truck-form/truck-form';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { AppRessource, ASSET_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { financialSummary } from '../../shared/utils/financial-summary';
import { recordLabel } from '../../shared/utils/record-label';
import { TrucksActions } from './trucks-actions';
import { Truck } from './trucks.models';
import { TrucksService } from './trucks.service';

@Component({
  providers: [TrucksActions],
  selector: 'app-trucks',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    SelectModule,
    TagModule,
    ...SHARED,
  ],
  templateUrl: './trucks.html',
})
export class Trucks extends ResourcePageBase<
  Truck,
  ObservableValue<ReturnType<TrucksService['stats']>>
> {
  readonly TruckForm = TruckForm;
  readonly FormMode = FormMode;
  readonly rowActions = inject(TrucksActions);
  readonly trucksTableActions = this.rowActions.trucksTableActions;

  constructor() {
    super(AppRessource.TRUCKS, inject(TrucksService));
  }

  protected override additionalFilters() {
    return {
      status:
        this.status() === 'ACTIVE_FLEET'
          ? undefined
          : this.status()?.toUpperCase().replaceAll(' ', '_'),
      purpose: this.status() === 'ACTIVE_FLEET' ? 'active' : undefined,
    };
  }

  readonly recordLabel = recordLabel;
  status = signal('ACTIVE_FLEET');
  statuses = [{ label: 'Active fleet', value: 'ACTIVE_FLEET' }, ...ASSET_STATUSES];
  filtered = computed(() =>
    this.rows().map((truck) => ({ ...truck, finance: financialSummary(truck.financials) })),
  );

  readonly commands = inject(ActionsService);
}
