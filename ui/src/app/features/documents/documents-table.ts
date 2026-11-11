import { CommonModule } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { combineLatest, firstValueFrom, of, switchMap, tap } from 'rxjs';
import { AppRessource, DOCUMENT_TYPES } from '../../core/config/domain-options';
import { ActionsService } from '../../core/services/actions.service';
import { ApiClient } from '../../data-access/http/api-client';
import { RecordAction } from '../../domain/models/record-state';
import { ResourceTableBase } from '../../shared/components/base/resource-table.base';
import { DataTable, TableAction } from '../../shared/components/data-table';
import { RemotePageState } from '../../shared/components/remote-page-state';
import { SHARED } from '../../shared/components/ui';
import { recordLabel } from '../../shared/utils/record-label';
import { requestState } from '../../shared/utils/request-state';
import { documentsTableColumns } from './documents-table-columns';
import { DocumentRecord } from './documents.models';
import { DocumentsService } from './documents.service';

@Component({
  selector: 'app-documents-table',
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
  templateUrl: './documents-table.html',
})
export class DocumentsTable extends ResourceTableBase<DocumentRecord> {
  override readonly displayColumns = computed(
    () => documentsTableColumns[this.view()] ?? this.columns,
  );
  constructor() {
    super(AppRessource.DOCUMENTS, inject(DocumentsService));
  }

  readonly recordLabel = recordLabel;
  private readonly commandDestroy = inject(DestroyRef);
  data = inject(DocumentsService);
  private readonly reviewState = toSignal(
    combineLatest([
      inject(ActivatedRoute).queryParamMap,
      toObservable(this.auth.company),
      toObservable(this.persistFilters),
    ]).pipe(
      switchMap(([params, company, main]) => {
        const id = params.get('documentId');
        return main && id && company ? requestState(this.data.get(id)) : of(undefined);
      }),
    ),
  );
  private readonly openRequestedDocument = effect(() => {
    const state = this.reviewState();
    this.table.query();
    this.reviewOpen = false;
    this.current = null;
    if (state?.value) this.open(state.value);
    if (state?.error) this.actionsService.notify(state.error, 'Could not open document', 'error');
  });
  mode = input('List');
  reviewOpen = false;
  current: DocumentRecord | null = null;
  editType: DocumentRecord['type'] = 'OTHER';
  saving = signal(false);
  commandError = signal('');
  types = [...DOCUMENT_TYPES];
  needsReview = computed(() => this.rows().filter((d) => d.status === 'UPLOADED').length);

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
          tap(() => this.actionsService.saved.next()),
          takeUntilDestroyed(this.commandDestroy),
        ),
      );
      this.reviewOpen = false;
      this.actionsService.notify('Document metadata reviewed.');
    } catch (commandError) {
      this.commandError.set((commandError as Error).message);
    } finally {
      this.saving.set(false);
    }
  }

  readonly commands = inject(ActionsService);
  private readonly actionApi = inject(ApiClient);

  readonly documentsTableActions: TableAction<DocumentRecord>[] = [
    {
      icon: 'pi pi-eye',
      tooltip: 'Review',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) => this.open(row),
    },
    {
      icon: 'pi pi-check',
      tooltip: 'Mark verified',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      visible: (row) => row.status === 'UPLOADED',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.run(() =>
          this.commands.mutate(
            this.actionApi.patch(`documents/${row.id}`, { status: 'VERIFIED' }),
            'Document verified.',
          ),
        ),
    },
    {
      icon: 'pi pi-trash',
      tooltip: 'Delete',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      severity: 'danger',
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.DOCUMENTS, row, row.fileName, RecordAction.DELETE),
    },
    {
      icon: 'pi pi-inbox',
      tooltip: 'Archive',
      allowedRoles: ['OWNER', 'ADMIN', 'DISPATCHER', 'ACCOUNTANT'],
      disabled: () => this.commands.actionBusy(),
      onClick: (row) =>
        this.commands.perform(AppRessource.DOCUMENTS, row, row.fileName, RecordAction.ARCHIVE),
    },
  ];
}
