import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { Component, inject, signal, computed } from '@angular/core';
import { SHARED } from '../../shared/components/ui';
import { WorkspaceService } from '../../core/services/workspace.service';
import { ActionsService } from '../../core/services/actions.service';
@Component({
  selector: 'app-inbox',
  imports: [CommonModule, FormsModule, RouterLink, ButtonModule, SkeletonModule, ...SHARED],
  templateUrl: './inbox.html',
})
export class Inbox {
  data = inject(WorkspaceService);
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
    this.data
      .inbox()
      .filter(
        (i) =>
          this.category() === 'All' ||
          i.category === this.category() ||
          i.status === this.category(),
      ),
  );
  item = computed(() => this.data.inbox().find((i) => i.id === this.selected()));
  count(c: string) {
    return this.data.inbox().filter((i) => c === 'All' || i.category === c || i.status === c)
      .length;
  }
  isOffer() {
    return this.item()?.category === 'Load Offers';
  }
  isReceipt() {
    return this.item()?.category === 'Receipts';
  }
  select(id: string) {
    this.selected.set(id);
  }

  async edit() {
    const item = this.item();
    if (!item) return;
    if (item.extraction?.some((f) => !f.confirmed)) {
      this.a.notify('Review and confirm each extracted field first.', 'Review required', 'warn');
      return;
    }
    await this.a.open(
      this.isOffer()
        ? 'New Load'
        : this.isReceipt()
          ? 'Add Fuel'
          : item.title.includes('Repair')
            ? 'Add Maintenance'
            : 'Upload Document',
    );
    this.a.values = Object.fromEntries((item.extraction || []).map((f) => [f.field, f.value]));
    const id = item.id;
    this.a.afterSave = async () => await this.data.setInboxStatus(id, 'Processed');
  }
  async confirmField(id: string, field: string) {
    try {
      await this.data.confirmExtraction(id, field);
    } catch (error) {
      this.a.notify((error as Error).message, 'Confirmation failed', 'error');
    }
  }
  process() {
    if (this.item()?.status !== 'Processed') this.edit();
  }
  ignore() {
    this.a.confirm('Dismiss this inbox item?', async () => {
      await this.data.removeInbox(this.selected());
      this.selected.set(this.filtered()[0]?.id || '');
      this.a.notify('Item removed from inbox.');
    });
  }
}
