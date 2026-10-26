import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { ActionsService } from '../../../core/services/actions.service';
import { RECORD_CONTEXT } from '../../../shared/utils/record-context';
import { LoadsService } from '../loads.service';

import { Column, DataTable } from '../../../shared/components/data-table';
import {
  documentColumns,
  expenseColumns,
  invoiceColumns,
} from '../../../shared/components/domain-columns';
import { RelationshipStrip } from '../../../shared/components/relationship-strip';
import { SHARED } from '../../../shared/components/ui';
import { invoiceRow } from '../../../shared/utils/view-rows';

@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: LoadsService }],
  selector: 'app-load-detail',
  imports: [
    CommonModule,
    RouterLink,
    ButtonModule,
    TabsModule,
    ...SHARED,
    DataTable,
    RelationshipStrip,
  ],
  templateUrl: './load-detail.html',
})
export class LoadDetail {
  number = Number;
  data = inject(LoadsService);
  actions = inject(ActionsService);
  params = toSignal(inject(ActivatedRoute).paramMap);
  load = this.data.detail;
  view = computed(() => (this.load() ? this.data.loadView(this.load()!) : undefined));
  financial = computed(() => this.data.loadFinance(this.load()?.id || ''));
  expenses = computed(() =>
    this.data.expenses().filter((expense) => expense.loadId === this.load()?.id),
  );
  invoices = computed(() =>
    this.data
      .invoices()
      .filter((invoice) =>
        this.data
          .invoiceLines()
          .some((line) => line.invoiceId === invoice.id && line.loadId === this.load()?.id),
      )
      .map((invoice) => invoiceRow(this.data, invoice)),
  );
  documents = computed(() =>
    this.data.documents().filter((document) => document.loadId === this.load()?.id),
  );
  invoiceColumns = invoiceColumns;
  expenseColumns = expenseColumns;
  documentColumns = documentColumns;
  stopColumns: Column[] = [];

  cancel() {
    this.actions.confirm('Cancel this load?', async () => {
      await this.data.updateLoad(this.load()!.id, 'CANCELLED');
      this.actions.notify('Load cancelled.');
    });
  }
  deliver() {
    if (!this.load()) return;
    this.actions.confirm('Mark this commercial load delivered?', async () => {
      await this.data.updateLoad(this.load()!.id, 'DELIVERED');
      this.actions.notify('Load marked delivered. Add a POD to complete the paperwork.');
    });
  }

  remove() {
    if (!this.load() || !this.view()?.tripId) return;
    const loadId = this.load()!.id;
    const tripId = this.view()!.tripId!;
    this.actions.confirm(
      `Remove ${loadId} from Trip ${tripId}? The load will become available for dispatch again.`,
      async () => {
        await this.data.removeLoadFromTrip(loadId);
        this.actions.notify(`${loadId} removed from ${tripId} and is available for dispatch.`);
      },
    );
  }
}
