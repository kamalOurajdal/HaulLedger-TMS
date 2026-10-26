import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { SHARED } from '../../shared/components/ui';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { TrucksService } from './trucks.service';

import { TagModule } from 'primeng/tag';
import { ASSET_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: TrucksService }],
  selector: 'app-trucks',
  imports: [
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
export class Trucks {
  private remoteFilters = bindRemoteFilters(() => ({
    search: this.query(),
    status: this.status()?.toUpperCase().replaceAll(' ', '_'),
  }));
  data = inject(TrucksService);
  onRoad = computed(() => this.data.trucks().filter((t) => t.status === 'IN_TRANSIT').length);
  profit = computed(() => this.data.trucks().reduce((sum, t) => sum + t.profit, 0));
  mpg = computed(() => {
    const rows = this.data.trucks().filter((t) => Number(t.averageMpg ?? 0) > 0);
    return rows.reduce((sum, t) => sum + Number(t.averageMpg ?? 0), 0) / (rows.length || 1);
  });
  a = inject(ActionsService);
  query = signal('');
  status = signal('');
  statuses = [...ASSET_STATUSES];
  filtered = computed(() => this.data.trucks());
}
