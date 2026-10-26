import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SHARED } from '../../../shared/components/ui';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { FuelService } from '../fuel.service';

import { toSignal } from '@angular/core/rxjs-interop';
import { ActionsService } from '../../../core/services/actions.service';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: FuelService }],
  selector: 'app-fuel-detail',
  imports: [CommonModule, FormsModule, RouterLink, ButtonModule, ...SHARED, RelationshipStrip],
  templateUrl: './fuel-detail.html',
})
export class FuelDetail {
  data = inject(FuelService);
  a = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  fuel = this.data.detail;
}
