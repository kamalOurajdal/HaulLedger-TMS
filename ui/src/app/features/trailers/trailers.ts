import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { AppRessource, ASSET_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { DataTable } from '../../shared/components/data-table';
import { FormMode } from '../../shared/forms/form-dialog-data';
import { TrailerForm } from './trailer-form/trailer-form';

import { SHARED } from '../../shared/components/ui';
import { TrailersActions } from './trailers-actions';
import { Trailer } from './trailers.models';
import { TrailersService } from './trailers.service';

@Component({
  providers: [TrailersActions],
  selector: 'app-trailers',
  imports: [
    CommonModule,
    FormsModule,
    ButtonModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    SelectModule,
    DataTable,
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
      scope: this.status() === 'ACTIVE_FLEET' ? 'active' : undefined,
    };
  }

  status = signal('');
  statuses = [...ASSET_STATUSES];

  readonly commands = inject(ActionsService);
}
