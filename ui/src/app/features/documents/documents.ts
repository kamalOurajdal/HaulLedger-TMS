import { TableSort } from '../../shared/components/table-sorting';
import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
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
import { DOCUMENT_STATUSES, DOCUMENT_TYPES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { Column, DataTable } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { requestState } from '../../shared/utils/request-state';
import { recordLabel } from '../../shared/utils/view-rows';
import { DocumentRecord } from './documents.models';
import { DocumentsService } from './documents.service';

@Component({
  selector: 'app-documents',
  imports: [
    RemotePageState,
    CommonModule,
    FormsModule,
    ButtonModule,
    InputTextModule,
    SelectButtonModule,
    SelectModule,
    ...SHARED,
    DataTable,
    DrawerModule,
  ],
  templateUrl: './documents.html',
})
export class Documents {
  readonly recordLabel = recordLabel;
  private readonly commandDestroy = inject(DestroyRef);
  data = inject(DocumentsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthStore);
  readonly refreshTick = signal(0);
  refresh() {
    this.refreshTick.update((n) => n + 1);
  }
  private readonly savedSubscription = inject(ActionsService)
    .saved.pipe(takeUntilDestroyed())
    .subscribe(() => this.refresh());
  private readonly companyChanges = toObservable(this.auth.company);
  readonly sort = signal<TableSort>({});
  private readonly sortChanges = toObservable(this.sort);
  readonly columnFilter = signal('');
  private readonly filtersQuery = computed(() => ({
    ...{
      search: this.query(),
      status: this.status(),
    },
    columnFilters: this.columnFilter(),
  }));
  private readonly filters$ = toObservable(this.filtersQuery).pipe(
    debounceTime(350),
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  readonly pageChanges = new Subject<{ page: number; pageSize: number }>();
  private readonly refreshChanges = toObservable(this.refreshTick);
  readonly listState = toSignal(
    combineLatest([this.filters$, this.companyChanges, this.sortChanges]).pipe(
      switchMap(([query, , sort]) =>
        combineLatest([
          this.pageChanges.pipe(startWith({ page: 1, pageSize: 10 })),
          this.refreshChanges,
        ]).pipe(
          switchMap(([page]) => requestState(this.data.list({ ...query, ...sort, ...page }))),
        ),
      ),
    ),
  );
  readonly loading = computed(() => this.listState()?.loading ?? true);
  readonly error = computed(() => this.listState()?.error ?? '');
  readonly meta = computed(
    () => this.listState()?.value?.meta ?? { page: 1, pageSize: 10, total: 0, totalPages: 0 },
  );
  readonly financials = computed(() => this.listState()?.value?.financials ?? {});
  readonly readDocuments = computed<DocumentRecord[]>(() => this.listState()?.value?.data ?? []);

  a = inject(ActionsService);
  mode = 'List';
  query = signal('');
  status = signal('');
  reviewOpen = false;
  current: DocumentRecord | null = null;
  editType: DocumentRecord['type'] = 'OTHER';
  saving = signal(false);
  commandError = signal('');
  types = [...DOCUMENT_TYPES];
  statuses = [...DOCUMENT_STATUSES];
  needsReview = computed(() => this.readDocuments().filter((d) => d.status === 'UPLOADED').length);
  filtered = computed(() => this.readDocuments());
  columns: Column[] = [
    { field: 'fileName', label: 'Document' },
    { field: 'type', label: 'Type' },
    { field: 'createdAt', label: 'Date', type: 'date' },
    {
      field: 'tripId',
      idField: 'tripId',
      label: 'Trip',
      type: 'link',
      route: '/trips',
      filter: false,
    },
    {
      field: 'loadId',
      idField: 'loadId',
      label: 'Load',
      type: 'link',
      route: '/loads',
      filter: false,
    },
    { field: 'status', label: 'Status', type: 'status' },
  ];
  open(d: DocumentRecord) {
    this.current = d;
    this.editType = d.type;
    this.reviewOpen = true;
  }
  async save() {
    if (this.saving() || !this.current) return;
    this.saving.set(true);
    this.commandError.set('');
    try {
      await firstValueFrom(
        this.data.updateDocument(this.current.id, { type: this.editType, status: 'VERIFIED' }).pipe(
          tap(() => this.refresh()),
          takeUntilDestroyed(this.commandDestroy),
        ),
      );
      this.reviewOpen = false;
      this.a.notify('Document metadata reviewed.');
    } catch (commandError) {
      this.commandError.set((commandError as Error).message);
    } finally {
      this.saving.set(false);
    }
  }
}
