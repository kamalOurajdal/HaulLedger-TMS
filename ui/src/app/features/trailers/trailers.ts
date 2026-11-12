import { FormMode } from '../../shared/forms/form-dialog-data';
import { TrailerForm } from './trailer-form/trailer-form';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource, ASSET_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { financialSummary } from '../../shared/utils/financial-summary';
import { recordLabel } from '../../shared/utils/record-label';
import { TrailersActions } from './trailers-actions';
import { Trailer } from './trailers.models';
import { TrailersService } from './trailers.service';

@Component({
  providers: [TrailersActions],
  selector: 'app-trailers',
  imports: [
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
  readonly TrailerForm = TrailerForm;
  readonly FormMode = FormMode;
  readonly rowActions = inject(TrailersActions);
  readonly trailersTableActions = this.rowActions.trailersTableActions;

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

  readonly commands = inject(ActionsService);
}
