import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { TooltipModule } from 'primeng/tooltip';
import { firstValueFrom, tap } from 'rxjs';
import { AppRessource } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { RecordAction } from '../../domain/models/record-state';
import { ObservableValue, ResourcePageBase } from '../../shared/components/base/resource-page.base';
import { TableAction } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { HasAccessPipe } from '../../shared/pipes/has-access.pipe';
import { InboxItem } from './inbox.models';
import { InboxService } from './inbox.service';

@Component({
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

  private readonly commandDestroy = inject(DestroyRef);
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

  async edit() {
    const item = this.item();
    if (
      !item ||
      item.archivedAt ||
      item.processedEntityId ||
      !['NEW', 'NEEDS_REVIEW'].includes(item.status)
    )
      return;
    if (item.extractionResult_inboxItem?.some((f) => !f.confirmed)) {
      this.actionsService.notify(
        'Review and confirm each extracted field first.',
        'Review required',
        'warn',
      );
      return;
    }
    const title = this.isOffer()
      ? 'New Load'
      : this.isReceipt()
        ? 'Add Fuel'
        : item.document?.type === 'MAINTENANCE_INVOICE'
          ? 'Add Maintenance'
          : 'Upload Document';
    if (title === 'Upload Document') {
      this.commands.uploadDocument();
      return;
    }
    await this.actionsService.open(title, '', {
      ...Object.fromEntries(
        (item.extractionResult_inboxItem || []).map((f) => [f.field, f.extractedValue]),
      ),
      sourceInboxId: item.id,
    });
  }
  async confirmField(id: string, field: string) {
    const extraction = this.rows()
      .find((item) => item.id === id)
      ?.extractionResult_inboxItem?.find((value) => value.field === field);
    if (!extraction) return;
    try {
      await firstValueFrom(
        this.data.confirmExtraction(id, extraction.id, String(extraction.extractedValue)).pipe(
          tap(() => this.refresh()),
          takeUntilDestroyed(this.commandDestroy),
        ),
      );
    } catch (error) {
      this.actionsService.notify((error as Error).message, 'Confirmation failed', 'error');
    }
  }
  process() {
    if (this.item()?.status !== 'PROCESSED') this.edit();
  }

  readonly commands = inject(ActionsService);

  readonly inboxTableActions: TableAction<InboxItem>[] = [
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.INBOX, row, 'InboxItem', RecordAction.DELETE),
    },
    {
      icon: 'pi pi-inbox',
      tooltip: 'Archive',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.INBOX, row, 'InboxItem', RecordAction.ARCHIVE),
    },
    {
      icon: 'pi pi-times',
      tooltip: 'Dismiss',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.INBOX, row, 'InboxItem', RecordAction.DISMISS),
    },
  ];
}
