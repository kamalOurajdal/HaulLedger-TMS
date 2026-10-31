import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MenuModule } from 'primeng/menu';
import { SelectModule } from 'primeng/select';
import { AppRessource, ASSET_STATUSES } from '../../core/config/domain-options';
import { LifecycleActionsService } from '../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../domain/models/lifecycle';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { financialSummary } from '../../shared/utils/financial-summary';
import { recordLabel } from '../../shared/utils/record-label';
import { Trailer } from './trailers.models';
import { TrailersService } from './trailers.service';

@Component({
  selector: 'app-trailers',
  imports: [
    MenuModule,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    InputTextModule,
    SelectModule,
    ...SHARED,
  ],
  templateUrl: './trailers.html',
})
export class Trailers extends ResourcePageBase<
  Trailer,
  ObservableValue<ReturnType<TrailersService['stats']>>
> {
  constructor() {
    super(AppRessource.TRAILERS, inject(TrailersService));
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

  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('trailers', record);
  }
  readonly recordLabel = recordLabel;
  readEntityFinance(kind: 'truck' | 'trailer' | 'driver', id: string) {
    return financialSummary(this.rows().find((trailer) => trailer.id === id)?.financials);
  }
  status = signal('');
  statuses = [...ASSET_STATUSES];
  cards = computed(() =>
    this.rows().map((trailer) => {
      const trip = trailer.currentTrip;
      return {
        ...trailer,
        truck: this.recordLabel(trip?.truck),
        driver: this.recordLabel(trip?.driver),
        tripId: trip?.id || '',
        tripNumber: trip?.tripNumber || '',
        finance: this.readEntityFinance('trailer', trailer.id),
        inspectionDue: Date.parse(trailer.inspectionExpiration ?? '') <= Date.now(),
      };
    }),
  );
  filtered = computed(() => this.cards());
}
