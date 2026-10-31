import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { recordLabel } from '../../shared/utils/record-label';
import { financialSummary } from '../../shared/utils/financial-summary';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { AppRessource, ASSET_STATUSES } from '../../core/config/domain-options';
import { LifecycleActionsService } from '../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../domain/models/lifecycle';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { Truck } from './trucks.models';
import { TrucksService } from './trucks.service';

@Component({
  selector: 'app-trucks',
  imports: [
    MenuModule,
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
  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('trucks', record);
  }
  status = signal('ACTIVE_FLEET');
  statuses = [{ label: 'Active fleet', value: 'ACTIVE_FLEET' }, ...ASSET_STATUSES];
  filtered = computed(() =>
    this.rows().map((truck) => ({ ...truck, finance: financialSummary(truck.financials) })),
  );
}
