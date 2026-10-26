import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TabsModule } from 'primeng/tabs';
import { LOAD_STATUSES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import { LoadsService } from './loads.service';

import { bindRemoteFilters } from '../../data-access/http/remote-filters';
import { LoadTable } from '../../shared/components/load-table';
import { SHARED } from '../../shared/components/ui';

@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: LoadsService }],
  selector: 'app-loads',
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    DatePickerModule,
    InputTextModule,
    SelectModule,
    TabsModule,
    IconFieldModule,
    InputIconModule,
    ...SHARED,
    LoadTable,
  ],
  templateUrl: './loads.html',
})
export class Loads {
  private remoteFilters = bindRemoteFilters(() => ({
    search: this.search(),
    origin: this.origin(),
    destination: this.destination(),
    tab: this.tab() === 'All' ? undefined : this.tab(),
    dateFrom: this.dates()?.[0]?.toISOString(),
    dateTo: this.dates()?.[1]?.toISOString(),
  }));
  data = inject(LoadsService);
  actions = inject(ActionsService);
  tab = signal('All');
  tabs = ['All', 'Available', 'Dispatched', 'Needs Attention', 'Delivered', 'Unpaid', 'Paid'];
  search = signal('');
  profitability = signal<string | null>(null);
  origin = signal('');
  destination = signal('');
  dates = signal<Date[] | null>(null);
  statuses = [...LOAD_STATUSES];
  active = computed(
    () =>
      this.data
        .loads()
        .filter((load) => ['DISPATCHED', 'PICKED_UP', 'IN_TRANSIT'].includes(load.status)).length,
  );
  delivered = computed(
    () => this.data.loads().filter((load) => load.status === 'DELIVERED').length,
  );
  revenue = computed(() =>
    this.data.loads().reduce((sum, load) => sum + Number(load.rate ?? 0), 0),
  );
  rpm = computed(
    () =>
      this.revenue() /
      (this.data.loads().reduce((sum, load) => sum + Number(load.estimatedRouteMiles ?? 0), 0) ||
        1),
  );
  filtered = computed(() => this.data.loads());
  reset() {
    this.search.set('');
    this.profitability.set(null);
    this.origin.set('');
    this.destination.set('');
    this.dates.set(null);
  }
}
