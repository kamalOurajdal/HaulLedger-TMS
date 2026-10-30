import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MenuModule } from 'primeng/menu';
import { SkeletonModule } from 'primeng/skeleton';
import {
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  firstValueFrom,
  shareReplay,
  startWith,
  Subject,
  switchMap,
  tap,
} from 'rxjs';
import { AuthStore } from '../../core/auth/auth-store';
import { ActionsService } from '../../core/services/actions.service';
import { LifecycleActionsService } from '../../core/services/lifecycle-actions.service';
import { LifecycleRecord } from '../../domain/models/lifecycle';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { resourceFilterState } from '../../shared/components/resource-filters/resource-filter-state';
import { SHARED } from '../../shared/components/ui';
import { requestState } from '../../shared/utils/request-state';
import { InboxItem } from './inbox.models';
import { InboxService } from './inbox.service';
import { AppRessource } from '../../core/config/domain-options';

@Component({
  selector: 'app-inbox',
  imports: [
    MenuModule,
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
export class Inbox {
  readonly lifecycleActions = inject(LifecycleActionsService);
  lifecycleMenuItems(record: LifecycleRecord) {
    return this.lifecycleActions.menuItems('inbox', record);
  }
  private readonly commandDestroy = inject(DestroyRef);
  data = inject(InboxService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  resource = AppRessource.INBOX;
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  readonly showArchived = signal(false);
  readonly resourceFilters = resourceFilterState(this.resource);
  private readonly filtersQuery = computed(() => ({
    purpose: this.showArchived() ? 'archived' : undefined,
    ...this.resourceFilters.query(),
  }));
  private readonly filters$ = toObservable(this.filtersQuery).pipe(
    debounceTime(350),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  readonly pageChanges = new Subject<{ page: number; pageSize: number }>();
  private readonly refreshChanges = toObservable(this.refreshTick);
  readonly listState = toSignal(
    combineLatest([this.filters$, this.companyChanges]).pipe(
      switchMap(([query]) =>
        combineLatest([
          this.pageChanges.pipe(startWith({ page: 1, pageSize: 10 })),
          this.refreshChanges,
        ]).pipe(switchMap(([page]) => requestState(this.data.list({ ...query, ...page })))),
      ),
    ),
  );
  readonly loading = computed(() => this.listState()?.loading ?? true);
  readonly error = computed(() => this.listState()?.error ?? '');
  readonly meta = computed(
    () => this.listState()?.value?.meta ?? { page: 1, pageSize: 10, total: 0, totalPages: 0 },
  );
  readonly financials = computed(() => this.listState()?.value?.financials ?? {});
  readonly readInbox = computed<InboxItem[]>(() => this.listState()?.value?.data ?? []);

  a = inject(ActionsService);
  category = signal('All');
  selected = signal(this.readInbox()[0]?.id ?? '');
  categories = [
    { name: 'All', icon: 'pi-inbox' },
    { name: 'Load Offers', icon: 'pi-box' },
    { name: 'Documents', icon: 'pi-file' },
    { name: 'Receipts', icon: 'pi-receipt' },
    { name: 'Needs Review', icon: 'pi-exclamation-circle' },
    { name: 'Processed', icon: 'pi-check-circle' },
  ];
  filtered = computed(() =>
    this.readInbox().filter((i) => this.category() === 'All' || this.matches(i, this.category())),
  );
  item = computed(() => this.readInbox().find((i) => i.id === this.selected()));
  count(c: string) {
    return this.readInbox().filter((i) => this.matches(i, c)).length;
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
      '',
      {
        ...Object.fromEntries(
          (item.extractionResult_inboxItem || []).map((f) => [f.field, f.extractedValue]),
        ),
        sourceInboxId: item.id,
      },
    );
  }
  async confirmField(id: string, field: string) {
    const extraction = this.readInbox()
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
      this.a.notify((error as Error).message, 'Confirmation failed', 'error');
    }
  }
  process() {
    if (this.item()?.status !== 'PROCESSED') this.edit();
  }
}
