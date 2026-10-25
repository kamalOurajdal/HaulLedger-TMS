import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { Component, inject, signal, computed } from '@angular/core';
import { SHARED } from '../../shared/components/ui';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
import { ASSET_STATUSES } from '../../core/config/domain-options';
import { TagModule } from 'primeng/tag';
@Component({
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
  data = inject(WorkspaceService);
  onRoad = computed(() => this.data.trucks().filter((t) => t.status === 'IN_TRANSIT').length);
  profit = computed(() => this.data.trucks().reduce((sum, t) => sum + t.profit, 0));
  mpg = computed(() => {
    const rows = this.data.trucks().filter((t) => t.mpg > 0);
    return rows.reduce((sum, t) => sum + t.mpg, 0) / (rows.length || 1);
  });
  a = inject(ActionsService);
  query = signal('');
  status = signal('');
  statuses = [...ASSET_STATUSES];
  filtered = computed(() => this.data.trucks());
}
