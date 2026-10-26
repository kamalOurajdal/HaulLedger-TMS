import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { SHARED } from '../../shared/components/ui';
import { RECORD_CONTEXT } from '../../shared/utils/record-context';
import type { InboxItem } from './inbox.models';
import { InboxService } from './inbox.service';

import { ActionsService } from '../../core/services/actions.service';
@Component({
  providers: [{ provide: RECORD_CONTEXT, useExisting: InboxService }],
  selector: 'app-inbox',
  imports: [CommonModule, FormsModule, RouterLink, ButtonModule, SkeletonModule, ...SHARED],
  templateUrl: './inbox.html',
})
export class Inbox {
  data = inject(InboxService);
  a = inject(ActionsService);
  category = signal('All');
  selected = signal(this.data.inbox()[0]?.id ?? '');
  loading = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;
  categories = [
    { name: 'All', icon: 'pi-inbox' },
    { name: 'Load Offers', icon: 'pi-box' },
    { name: 'Documents', icon: 'pi-file' },
    { name: 'Receipts', icon: 'pi-receipt' },
    { name: 'Needs Review', icon: 'pi-exclamation-circle' },
    { name: 'Processed', icon: 'pi-check-circle' },
  ];
  filtered = computed(() =>
    this.data.inbox().filter((i) => this.category() === 'All' || this.matches(i, this.category())),
  );
  item = computed(() => this.data.inbox().find((i) => i.id === this.selected()));
  count(c: string) {
    return this.data.inbox().filter((i) => this.matches(i, c)).length;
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

  async edit() {
    const item = this.item();
    if (!item) return;
    if (item.extractionResult_inboxItem?.some((f) => !f.confirmed)) {
      this.a.notify('Review and confirm each extracted field first.', 'Review required', 'warn');
      return;
    }
    await this.a.open(
      this.isOffer()
        ? 'New Load'
        : this.isReceipt()
          ? 'Add Fuel'
          : item.document?.type === 'MAINTENANCE_INVOICE'
            ? 'Add Maintenance'
            : 'Upload Document',
    );
    this.a.values = Object.fromEntries(
      (item.extractionResult_inboxItem || []).map((f) => [f.field, f.extractedValue]),
    );
    const id = item.id;
    this.a.afterSave = async () => await this.data.setInboxStatus(id, 'PROCESSED');
  }
  async confirmField(id: string, field: string) {
    try {
      await this.data.confirmExtraction(id, field);
    } catch (error) {
      this.a.notify((error as Error).message, 'Confirmation failed', 'error');
    }
  }
  process() {
    if (this.item()?.status !== 'PROCESSED') this.edit();
  }
  ignore() {
    this.a.confirm('Dismiss this inbox item?', async () => {
      await this.data.removeInbox(this.selected());
      this.selected.set(this.filtered()[0]?.id || '');
      this.a.notify('Item removed from inbox.');
    });
  }
}
