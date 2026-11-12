import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { TooltipModule } from 'primeng/tooltip';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { HasAccessPipe } from '../../shared/pipes/has-access.pipe';
import { InboxActions } from './inbox-actions';
import { InboxItem } from './inbox.models';
import { InboxService } from './inbox.service';

@Component({
  providers: [InboxActions],
  selector: 'app-inbox',
  imports: [
    HasAccessPipe,
    TooltipModule,
    RemotePageState,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonModule,
    SkeletonModule,
    ...SHARED,
  ],
  templateUrl: './inbox.html',
})
export class Inbox extends ResourcePageBase<
  InboxItem,
  ObservableValue<ReturnType<InboxService['stats']>>
> {
  constructor() {
    super(AppRessource.INBOX, inject(InboxService), { loadStats: false });
  }

  protected override additionalFilters() {
    return { purpose: this.showArchived() ? 'archived' : undefined };
  }

  data = inject(InboxService);
  readonly showArchived = signal(false);
  category = signal('All');
  selected = signal(this.rows()[0]?.id ?? '');
  categories = [
    { name: 'All', icon: 'pi-inbox' },
    { name: 'Load Offers', icon: 'pi-box' },
    { name: 'Documents', icon: 'pi-file' },
    { name: 'Receipts', icon: 'pi-receipt' },
    { name: 'Needs Review', icon: 'pi-exclamation-circle' },
    { name: 'Processed', icon: 'pi-check-circle' },
  ];
  filtered = computed(() =>
    this.rows().filter((i) => this.category() === 'All' || this.matches(i, this.category())),
  );
  item = computed(() => this.rows().find((i) => i.id === this.selected()));
  count(c: string) {
    return this.rows().filter((i) => this.matches(i, c)).length;
  }
  matches(item: InboxItem, category: string) {
    if (category === 'All') return true;
    if (category === 'Needs Review') return ['NEW', 'NEEDS_REVIEW'].includes(item.status);
    if (category === 'Processed') return item.status === 'PROCESSED';
    if (category === 'Load Offers') return item.document?.type === 'LOAD_OFFER';
    if (category === 'Receipts') return item.document?.type === 'FUEL_RECEIPT';
    return category === 'Documents' && !!item.documentId;
  }
  title(item: InboxItem) {
    return (
      item.rawText?.split('\n')[0]?.slice(0, 120) || item.document?.fileName || 'Document received'
    );
  }
  isOffer() {
    return this.item()?.document?.type === 'LOAD_OFFER';
  }
  isReceipt() {
    return this.item()?.document?.type === 'FUEL_RECEIPT';
  }
  select(id: string) {
    this.selected.set(id);
  }

  edit() {
    const item = this.item();
    return item ? this.rowActions.editItem(item) : undefined;
  }
  confirmField(id: string, field: string) {
    const item = this.rows().find((item) => item.id === id);
    return item ? this.rowActions.confirmField(item, field) : undefined;
  }
  process() {
    if (this.item()?.status !== 'PROCESSED') this.edit();
  }

  readonly commands = inject(ActionsService);

  readonly rowActions = inject(InboxActions);
  readonly inboxTableActions = this.rowActions.inboxTableActions;
}
