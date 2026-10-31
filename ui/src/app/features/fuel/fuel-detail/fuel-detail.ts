import { ResourceDetailBase } from '../../../shared/components/resource-detail/resource-detail.base';
import { AppRessource } from '../../../core/config/domain-options';
import { FuelTransaction } from '../fuel.models';
import { DetailLoading } from '../../detail-loading';
import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { RemotePageState } from '../../../shared/components/remote-page-state';
import { SHARED } from '../../../shared/components/ui';
import { recordLabel } from '../../../shared/utils/record-label';
import { FuelService } from '../fuel.service';

@Component({
  selector: 'app-fuel-detail',
  imports: [
    DetailLoading,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    ...SHARED,
    RelationshipStrip,
  ],
  templateUrl: './fuel-detail.html',
})
export class FuelDetail extends ResourceDetailBase<FuelTransaction, FuelService> {
  constructor() {
    super(AppRessource.FUEL, inject(FuelService));
  }

  readonly recordLabel = recordLabel;
  readonly a = this.actionService;
  fuel = this.readDetail;
}
